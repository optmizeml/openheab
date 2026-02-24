/**
 * Enhanced Follow-Up Sequencing
 * Phase 2: Automated follow-up emails for outreach campaigns
 */

import { createServiceClient } from '@/lib/supabase/service'
import { getGoogleOAuthClient } from '@/lib/google/oauth'
import { google } from 'googleapis'
import { withGoogleApiRetry } from '@/lib/utils/retry'
import { emitEvent, incrementMetric } from './engine'

export interface FollowUpSchedule {
  day: number // Days after initial email
  subject: string
  body: string
  type: 'soft' | 'value_add' | 'final'
}

/**
 * Default follow-up sequence
 */
export function getDefaultFollowUpSequence(initialSubject: string, offer: string, leadName?: string): FollowUpSchedule[] {
  return [
    {
      day: 3,
      type: 'soft',
      subject: `Re: ${initialSubject}`,
      body: `Hi ${leadName || 'there'},

Just following up on my previous email. Did you get a chance to review it?

I'd love to hear your thoughts on ${offer}.

Best regards`,
    },
    {
      day: 7,
      type: 'value_add',
      subject: `Re: ${initialSubject}`,
      body: `Hi ${leadName || 'there'},

I wanted to share something that might be relevant to you: [relevant resource or insight].

This relates to ${offer} and might be helpful.

Would you be open to a quick chat?

Best regards`,
    },
    {
      day: 14,
      type: 'final',
      subject: `Re: ${initialSubject}`,
      body: `Hi ${leadName || 'there'},

This will be my last email on this topic. I understand you're busy, so I won't follow up again.

If you're interested in ${offer}, feel free to reach out anytime.

Best regards`,
    },
  ]
}

/**
 * Check if follow-up should be sent
 */
export async function shouldSendFollowUp(
  sentEmailId: string,
  followUpDay: number,
  supabase: any
): Promise<{ shouldSend: boolean; reason?: string }> {
  // Get sent email record
  const { data: sentEmail } = await supabase
    .from('sent_emails')
    .select('sent_at, reply_received_at, follow_up_count, qualified')
    .eq('id', sentEmailId)
    .single()

  if (!sentEmail) {
    return { shouldSend: false, reason: 'Sent email not found' }
  }

  // Don't send follow-up if already replied
  if (sentEmail.reply_received_at) {
    return { shouldSend: false, reason: 'Lead already replied' }
  }

  // Don't send follow-up if qualified (they might have replied positively)
  if (sentEmail.qualified) {
    return { shouldSend: false, reason: 'Lead already qualified' }
  }

  // Check if enough time has passed
  const sentAt = new Date(sentEmail.sent_at)
  const daysSinceSent = Math.floor((Date.now() - sentAt.getTime()) / (1000 * 60 * 60 * 24))

  if (daysSinceSent < followUpDay) {
    return { shouldSend: false, reason: `Not enough time passed (${daysSinceSent} days, need ${followUpDay})` }
  }

  // Check follow-up count (max 3 follow-ups)
  const followUpCount = sentEmail.follow_up_count || 0
  if (followUpCount >= 3) {
    return { shouldSend: false, reason: 'Maximum follow-ups reached' }
  }

  return { shouldSend: true }
}

/**
 * Send follow-up email
 */
export async function sendFollowUp(
  sentEmail: any,
  followUp: FollowUpSchedule,
  goalId: string,
  runId: string,
  userId: string,
  supabase: any
): Promise<{ success: boolean; error?: string }> {
  try {
    // Check if should send
    const check = await shouldSendFollowUp(sentEmail.id, followUp.day, supabase)
    if (!check.shouldSend) {
      return { success: false, error: check.reason }
    }

    // Get Gmail client
    const oauth2Client = await getGoogleOAuthClient(userId)
    const gmail = google.gmail({ version: 'v1', auth: oauth2Client })

    // Create follow-up message
    const rawMessage = [
      `To: ${sentEmail.to_email}`,
      `Subject: ${followUp.subject}`,
      `In-Reply-To: <${sentEmail.gmail_message_id}@mail.gmail.com>`,
      `References: <${sentEmail.gmail_message_id}@mail.gmail.com>`,
      'Content-Type: text/plain; charset=utf-8',
      '',
      followUp.body,
    ].join('\n')

    const encodedMessage = Buffer.from(rawMessage)
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '')

    // Send follow-up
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

    if (!sendResult.success) {
      return {
        success: false,
        error: sendResult.error?.message || 'Failed to send follow-up',
      }
    }

    // Update sent_email record
    await supabase
      .from('sent_emails')
      .update({
        follow_up_count: (sentEmail.follow_up_count || 0) + 1,
        last_follow_up_at: new Date().toISOString(),
        last_follow_up_type: followUp.type,
      })
      .eq('id', sentEmail.id)

    // Emit event
    await emitEvent(runId, goalId, {
      kind: 'result',
      message: `Follow-up ${followUp.type} sent to ${sentEmail.to_email} (day ${followUp.day})`,
      data: {
        email: sentEmail.to_email,
        followUpDay: followUp.day,
        followUpType: followUp.type,
      },
    })

    await incrementMetric(goalId, 'follow_ups_sent', 1)

    return { success: true }
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Failed to send follow-up',
    }
  }
}

/**
 * Process scheduled follow-ups for a goal
 * Called by cron job or during goal execution
 */
export async function processFollowUps(
  goalId: string,
  runId: string,
  userId: string,
  supabase: any
): Promise<{ processed: number; sent: number; skipped: number }> {
  const result = { processed: 0, sent: 0, skipped: 0 }

  // Get goal info
  const { data: goal } = await supabase
    .from('goals')
    .select('input_json, type')
    .eq('id', goalId)
    .single()

  if (!goal || goal.type !== 'GET_CLIENTS') {
    return result
  }

  // Get all sent emails without replies
  const { data: sentEmails } = await supabase
    .from('sent_emails')
    .select('*')
    .eq('goal_id', goalId)
    .is('reply_received_at', null)
    .eq('qualified', false)
    .order('sent_at', { ascending: true })

  if (!sentEmails || sentEmails.length === 0) {
    return result
  }

  // Get follow-up sequence
  const followUpSequence = getDefaultFollowUpSequence(
    sentEmails[0]?.subject || 'Quick question',
    goal.input_json?.offer || 'my service',
    sentEmails[0]?.to_name
  )

  // Process each sent email
  for (const sentEmail of sentEmails) {
    result.processed++

    // Check which follow-up should be sent
    const sentAt = new Date(sentEmail.sent_at)
    const daysSinceSent = Math.floor((Date.now() - sentAt.getTime()) / (1000 * 60 * 60 * 24))

    // Find appropriate follow-up
    const followUp = followUpSequence.find(f => daysSinceSent >= f.day && daysSinceSent < f.day + 2)

    if (!followUp) {
      result.skipped++
      continue
    }

    // Check if this follow-up was already sent
    const followUpCount = sentEmail.follow_up_count || 0
    const expectedFollowUpIndex = followUpSequence.findIndex(f => f.day === followUp.day)

    if (followUpCount > expectedFollowUpIndex) {
      result.skipped++
      continue
    }

    // Send follow-up
    const sendResult = await sendFollowUp(sentEmail, followUp, goalId, runId, userId, supabase)

    if (sendResult.success) {
      result.sent++
    } else {
      result.skipped++
    }
  }

  return result
}
