export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getGoogleOAuthClient } from '@/lib/google/oauth'
import { google } from 'googleapis'
import { generateEmailReplyDedupeKey, normalizeContentForDedupe } from '@/lib/utils/dedupe-keys'
import { withGoogleApiRetry, categorizeError } from '@/lib/utils/retry'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { messageId, reply } = body

    if (!messageId || !reply) {
      return NextResponse.json({ error: 'Message ID and reply required' }, { status: 400 })
    }

    // Get message
    const { data: message } = await supabase
      .from('messages')
      .select('*')
      .eq('id', messageId)
      .eq('user_id', user.id)
      .single()

    if (!message || message.channel !== 'gmail') {
      return NextResponse.json({ error: 'Message not found' }, { status: 404 })
    }

    // Generate dedupe key for idempotency check
    const normalizedIntent = normalizeContentForDedupe(reply)
    const dedupeKey = generateEmailReplyDedupeKey({
      userId: user.id,
      threadId: message.thread_id || message.id,
      normalizedReplyIntent: normalizedIntent,
    })

    // Check if action already exists and is completed (idempotency)
    const { data: existingAction } = await supabase
      .from('agent_actions')
      .select('id, status')
      .eq('user_id', user.id)
      .eq('dedupe_key', dedupeKey)
      .eq('status', 'completed')
      .single()

    if (existingAction) {
      // Already sent - return success without re-executing
      return NextResponse.json({ success: true, actionId: existingAction.id, message: 'Email already sent' })
    }

    // Get OAuth client
    const oauth2Client = await getGoogleOAuthClient(user.id)
    const gmail = google.gmail({ version: 'v1', auth: oauth2Client })

    // Get original message to reply to (with retry)
    const getMessageResult = await withGoogleApiRetry(
      () => gmail.users.messages.get({
        userId: 'me',
        id: message.external_id,
      }),
      (attempt, error, delayMs) => {
        console.log(`Gmail API retry ${attempt}: ${error.message}, retrying in ${delayMs}ms`)
      }
    )

    if (!getMessageResult.success) {
      const category = getMessageResult.finalCategory || categorizeError(getMessageResult.error)
      
      if (category === 'auth') {
        return NextResponse.json(
          { error: 'Gmail authentication failed. Please reconnect your Google account.', requiresReconnect: true },
          { status: 401 }
        )
      }
      
      return NextResponse.json(
        { error: `Failed to fetch message: ${getMessageResult.error?.message || 'Unknown error'}` },
        { status: 500 }
      )
    }

    const originalMessage = getMessageResult.data!

    const headers = originalMessage.data.payload?.headers || []
    const threadId = originalMessage.data.threadId
    const replyTo = headers.find((h: any) => h.name === 'From')?.value || ''
    const subject = headers.find((h: any) => h.name === 'Subject')?.value || ''
    const replySubject = subject.startsWith('Re:') ? subject : `Re: ${subject}`

    // Create reply message
    const rawMessage = [
      `To: ${replyTo}`,
      `Subject: ${replySubject}`,
      `In-Reply-To: ${headers.find((h: any) => h.name === 'Message-ID')?.value || ''}`,
      `References: ${headers.find((h: any) => h.name === 'Message-ID')?.value || ''}`,
      'Content-Type: text/plain; charset=utf-8',
      '',
      reply,
    ].join('\n')

    // Encode message
    const encodedMessage = Buffer.from(rawMessage).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

    // Send message (with retry)
    const sendResult = await withGoogleApiRetry(
      () => gmail.users.messages.send({
        userId: 'me',
        requestBody: {
          raw: encodedMessage,
          threadId,
        },
      }),
      (attempt, error, delayMs) => {
        console.log(`Gmail send retry ${attempt}: ${error.message}, retrying in ${delayMs}ms`)
      }
    )

    if (!sendResult.success) {
      const category = sendResult.finalCategory || categorizeError(sendResult.error)
      
      if (category === 'auth') {
        return NextResponse.json(
          { error: 'Gmail authentication failed. Please reconnect your Google account.', requiresReconnect: true },
          { status: 401 }
        )
      }
      
      // Log error for observability
      console.error('Gmail send failed after retries:', sendResult.error)
      
      // Update message status to indicate failure (needs retry)
      await supabase
        .from('messages')
        .update({ status: 'read' }) // Reset to read so it can be retried
        .eq('id', messageId)

      return NextResponse.json(
        { error: `Failed to send email: ${sendResult.error?.message || 'Unknown error'}` },
        { status: 500 }
      )
    }

    // Update message status
    await supabase
      .from('messages')
      .update({
        status: 'replied',
        auto_sent: true,
        draft_reply: reply,
        processed_at: new Date().toISOString(),
      })
      .eq('id', messageId)

    // Log action with completion language (upsert by dedupe_key for idempotency)
    const { data: action } = await supabase
      .from('agent_actions')
      .select('id')
      .eq('user_id', user.id)
      .eq('dedupe_key', dedupeKey)
      .single()

    if (action) {
      // Update existing action
      await supabase
        .from('agent_actions')
        .update({
          status: 'completed',
          user_visible_summary: `Handled message from ${message.sender_email}`,
          user_visible_why: 'Reply sent successfully',
        })
        .eq('id', action.id)
    } else {
      // Create new action (if called directly, not via orchestrator)
      try {
        await supabase.from('agent_actions').insert({
          user_id: user.id,
          agent_name: 'InboxAgent',
          action_type: 'email_sent',
          resource_type: 'message',
          resource_id: messageId,
          explanation: `Sent reply to ${message.sender_email}`,
          status: 'completed',
          user_visible_summary: `Handled message from ${message.sender_email}`,
          user_visible_why: 'Reply sent successfully',
          undo_possible: true,
          dedupe_key: dedupeKey,
        })
      } catch (error) {
        // Ignore unique constraint violation (action was created by orchestrator concurrently)
      }
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('Gmail send error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
