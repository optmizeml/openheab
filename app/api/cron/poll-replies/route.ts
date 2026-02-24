import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getGoogleOAuthClient } from '@/lib/google/oauth'
import { google } from 'googleapis'
import { emitEvent, incrementMetric } from '@/lib/executeos/engine'
import { withGoogleApiRetry } from '@/lib/utils/retry'
import { recordSuccess } from '@/lib/executeos/outcome-memory'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

/**
 * Reply Polling Cron Job
 * Checks Gmail threads for replies to sent emails
 * Runs every 60-120 seconds for active GET_CLIENTS goals
 */
export async function POST(request: NextRequest) {
  // Verify cron secret
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createServiceClient()

  try {
    // Get active GET_CLIENTS goals
    const { data: activeGoals } = await supabase
      .from('goals')
      .select('id, user_id, input_json')
      .eq('type', 'GET_CLIENTS')
      .in('status', ['running', 'pending'])

    if (!activeGoals || activeGoals.length === 0) {
      return NextResponse.json({ message: 'No active GET_CLIENTS goals', checked: 0 })
    }

    let totalChecked = 0
    let totalReplies = 0

    for (const goal of activeGoals) {
      try {
        // Get unsent emails for this goal (no reply yet)
        const { data: sentEmails } = await supabase
          .from('sent_emails')
          .select('*')
          .eq('goal_id', goal.id)
          .eq('user_id', goal.user_id)
          .is('reply_received_at', null)
          .not('gmail_thread_id', 'is', null)

        if (!sentEmails || sentEmails.length === 0) continue

        // Get Gmail client
        let gmail
        try {
          const oauth2Client = await getGoogleOAuthClient(goal.user_id)
          gmail = google.gmail({ version: 'v1', auth: oauth2Client })
        } catch (error) {
          console.error(`Failed to get Gmail client for goal ${goal.id}:`, error)
          continue
        }

        // Get latest run for this goal
        const { data: latestRun } = await supabase
          .from('execution_runs')
          .select('id')
          .eq('goal_id', goal.id)
          .order('started_at', { ascending: false })
          .limit(1)
          .single()

        const runId = latestRun?.id || goal.id

        // Check each thread for replies
        for (const sentEmail of sentEmails) {
          if (!sentEmail.gmail_thread_id) continue

          totalChecked++

          try {
            // Get thread from Gmail
            const threadResult = await withGoogleApiRetry(
              () => gmail.users.threads.get({
                userId: 'me',
                id: sentEmail.gmail_thread_id,
              }),
              () => {} // Silent retry
            )

            if (!threadResult.success || !threadResult.data) {
              continue
            }

            const thread = threadResult.data.data
            const messages = thread.messages || []

            // Find replies (messages after the original)
            const originalMessageIndex = messages.findIndex(
              (msg: any) => msg.id === sentEmail.gmail_message_id
            )

            if (originalMessageIndex === -1) continue

            // Check for new messages after the original
            const replies = messages.slice(originalMessageIndex + 1)

            if (replies.length === 0) continue

            // Get the latest reply
            const latestReply = replies[replies.length - 1]
            const replyPayload = latestReply.payload

            // Extract reply body
            let replyBody = ''
            if (replyPayload?.body?.data) {
              replyBody = Buffer.from(replyPayload.body.data, 'base64').toString()
            } else if (replyPayload?.parts) {
              for (const part of replyPayload.parts) {
                if (part.mimeType === 'text/plain' && part.body?.data) {
                  replyBody = Buffer.from(part.body.data, 'base64').toString()
                  break
                }
              }
            }

            // Extract sender
            const headers = replyPayload?.headers || []
            const from = headers.find((h: any) => h.name === 'From')?.value || ''
            const replyEmail = from.match(/<(.+)>/)?.[1] || from

            // Verify it's from the recipient
            if (!replyEmail.toLowerCase().includes(sentEmail.to_email.toLowerCase())) {
              continue
            }

            // Update sent_email record
            await supabase
              .from('sent_emails')
              .update({
                reply_received_at: new Date().toISOString(),
                reply_body: replyBody,
              })
              .eq('id', sentEmail.id)

            // Emit event
            await emitEvent(runId, goal.id, {
              kind: 'result',
              message: `Reply received from ${sentEmail.to_email}`,
              data: {
                email: sentEmail.to_email,
                replyBody: replyBody.substring(0, 200), // First 200 chars
              },
            })

            await incrementMetric(goal.id, 'replies_received', 1)

            // Phase 4: Record reply success in outcome memory
            try {
              const sentAt = new Date(sentEmail.sent_at)
              const replyAt = new Date()
              const responseTimeHours = (replyAt.getTime() - sentAt.getTime()) / (1000 * 60 * 60)

              await recordSuccess(goal.user_id, 'GET_CLIENTS', {
                subjectLine: sentEmail.subject,
                sendTime: sentEmail.sent_at,
                responseTime: responseTimeHours,
              })
            } catch (memoryError) {
              console.error('Error recording reply success in outcome memory:', memoryError)
            }

            // Qualify lead
            const qualified = await qualifyLead(replyBody, goal.input_json?.offer || '')

            if (qualified) {
              await supabase
                .from('sent_emails')
                .update({ qualified: true })
                .eq('id', sentEmail.id)

              await emitEvent(runId, goal.id, {
                kind: 'result',
                message: `Lead qualified: ${sentEmail.to_email}`,
                data: { email: sentEmail.to_email },
              })

              await incrementMetric(goal.id, 'qualified_leads', 1)

              // Send calendly link if available
              const calendlyLink = goal.input_json?.calendlyLink
              if (calendlyLink) {
                await sendCalendlyLink(
                  sentEmail,
                  calendlyLink,
                  goal.user_id,
                  runId,
                  goal.id,
                  gmail,
                  supabase
                )
              }
            }

            totalReplies++
          } catch (error: any) {
            console.error(`Error checking thread ${sentEmail.gmail_thread_id}:`, error)
          }
        }

        // Phase 2: Process follow-ups for this goal
        try {
          const { processFollowUps } = await import('@/lib/executeos/follow-up-sequencing')
          const followUpResult = await processFollowUps(goal.id, runId, goal.user_id, supabase)
          
          if (followUpResult.sent > 0) {
            console.log(`Sent ${followUpResult.sent} follow-ups for goal ${goal.id}`)
          }
        } catch (followUpError: any) {
          console.error(`Error processing follow-ups for goal ${goal.id}:`, followUpError)
        }
      } catch (error: any) {
        console.error(`Error processing goal ${goal.id}:`, error)
      }
    }

    return NextResponse.json({
      message: 'Reply polling complete',
      checked: totalChecked,
      replies: totalReplies,
    })
  } catch (error: any) {
    console.error('Reply polling error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to poll replies' },
      { status: 500 }
    )
  }
}

/**
 * Simple qualification logic (can be enhanced with LLM)
 */
async function qualifyLead(replyBody: string, offer: string): Promise<boolean> {
  const lowerReply = replyBody.toLowerCase()

  // Positive indicators
  const positiveKeywords = [
    'interested',
    'yes',
    'sure',
    'sounds good',
    'let\'s talk',
    'schedule',
    'available',
    'would love',
    'definitely',
    'absolutely',
  ]

  // Negative indicators
  const negativeKeywords = [
    'not interested',
    'no thanks',
    'unsubscribe',
    'remove',
    'stop',
    'don\'t contact',
  ]

  // Check for negative first
  for (const keyword of negativeKeywords) {
    if (lowerReply.includes(keyword)) {
      return false
    }
  }

  // Check for positive
  for (const keyword of positiveKeywords) {
    if (lowerReply.includes(keyword)) {
      return true
    }
  }

  // If reply is substantial (more than 50 chars), likely interested
  if (replyBody.trim().length > 50) {
    return true
  }

  return false
}

/**
 * Send calendly link as follow-up
 */
async function sendCalendlyLink(
  sentEmail: any,
  calendlyLink: string,
  userId: string,
  runId: string,
  goalId: string,
  gmail: any,
  supabase: any
): Promise<void> {
  try {
    const followUpSubject = `Re: ${sentEmail.subject}`
    const followUpBody = `Hi ${sentEmail.to_name || 'there'},

Thanks for your interest! Here's my calendar link to schedule a call:

${calendlyLink}

Looking forward to chatting!

Best regards`

    const rawMessage = [
      `To: ${sentEmail.to_email}`,
      `Subject: ${followUpSubject}`,
      `In-Reply-To: <${sentEmail.gmail_message_id}@mail.gmail.com>`,
      `References: <${sentEmail.gmail_message_id}@mail.gmail.com>`,
      'Content-Type: text/plain; charset=utf-8',
      '',
      followUpBody,
    ].join('\n')

    const encodedMessage = Buffer.from(rawMessage)
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '')

    const sendResult = await withGoogleApiRetry(
      () => gmail.users.messages.send({
        userId: 'me',
        requestBody: {
          raw: encodedMessage,
          threadId: sentEmail.gmail_thread_id,
        },
      }),
      () => {}
    )

    if (sendResult.success) {
      await supabase
        .from('sent_emails')
        .update({ calendly_link_sent_at: new Date().toISOString() })
        .eq('id', sentEmail.id)

      await emitEvent(runId, goalId, {
        kind: 'result',
        message: `Calendly link sent to ${sentEmail.to_email}`,
        data: { email: sentEmail.to_email },
      })

      await incrementMetric(goalId, 'call_links_sent', 1)
    }
  } catch (error: any) {
    console.error(`Failed to send calendly link to ${sentEmail.to_email}:`, error)
  }
}
