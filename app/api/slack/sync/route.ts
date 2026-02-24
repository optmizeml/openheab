export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { InboxAgent } from '@/lib/agents/inbox-agent'
import { WebClient } from '@slack/web-api'
import { withSlackApiRetry, categorizeError } from '@/lib/utils/retry'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Get OAuth connection
    const { data: oauth } = await supabase
      .from('oauth_connections')
      .select('access_token')
      .eq('user_id', user.id)
      .eq('provider', 'slack')
      .single()

    if (!oauth) {
      return NextResponse.json({ error: 'Slack not connected' }, { status: 400 })
    }

    // Get identity profile
    const { data: profile } = await supabase
      .from('identity_profiles')
      .select('*')
      .eq('user_id', user.id)
      .single()

    if (!profile) {
      return NextResponse.json({ error: 'Identity profile not found' }, { status: 400 })
    }

    // Initialize Slack client
    const client = new WebClient(oauth.access_token)

    // Get DMs (direct messages) with retry
    const listResult = await withSlackApiRetry(
      () => client.conversations.list({
        types: 'im',
        limit: 100,
      }),
      (attempt, error, delayMs) => {
        console.log(`Slack API retry ${attempt}: ${error.message}, retrying in ${delayMs}ms`)
      }
    )

    if (!listResult.success) {
      const category = listResult.finalCategory || categorizeError(listResult.error)
      
      if (category === 'auth') {
        return NextResponse.json(
          { error: 'Slack authentication failed. Please reconnect your Slack account.', requiresReconnect: true },
          { status: 401 }
        )
      }
      
      return NextResponse.json(
        { error: `Failed to sync Slack: ${listResult.error?.message || 'Unknown error'}` },
        { status: 500 }
      )
    }

    const conversations = listResult.data!

    const inboxAgent = new InboxAgent({ userId: user.id, identity: profile })
    let syncedCount = 0

    for (const conversation of conversations.channels || []) {
      if (!conversation.id) continue

      // Get messages from this conversation (with retry)
      const historyResult = await withSlackApiRetry(
        () => client.conversations.history({
          channel: conversation.id!,
          limit: 20,
        }),
        (attempt, error, delayMs) => {
          console.log(`Slack history retry ${attempt}: ${error.message}, retrying in ${delayMs}ms`)
        }
      )

      if (!historyResult.success) {
        // Log error but continue with other conversations
        console.error(`Failed to get history for conversation ${conversation.id}:`, historyResult.error)
        continue
      }

      const messagesResponse = historyResult.data!

      for (const message of messagesResponse.messages || []) {
        if (!message.ts || message.subtype || message.bot_id) continue

        // Check if message already exists
        const { data: existing } = await supabase
          .from('messages')
          .select('id')
          .eq('user_id', user.id)
          .eq('channel', 'slack')
          .eq('external_id', `${conversation.id}_${message.ts}`)
          .single()

        if (existing) continue

        // Get user info for sender (with retry)
        let userInfo = null
        if (message.user) {
          const userInfoResult = await withSlackApiRetry(
            () => client.users.info({ user: message.user! }),
            (attempt, error, delayMs) => {
              console.log(`Slack user info retry ${attempt}: ${error.message}, retrying in ${delayMs}ms`)
            }
          )
          
          if (userInfoResult.success) {
            userInfo = userInfoResult.data
          }
        }

        // Save message
        const { data: savedMessage } = await supabase
          .from('messages')
          .insert({
            user_id: user.id,
            channel: 'slack',
            external_id: `${conversation.id}_${message.ts}`,
            thread_id: message.thread_ts || null,
            sender_email: userInfo?.user?.profile?.email || null,
            sender_name: userInfo?.user?.real_name || userInfo?.user?.name || 'Unknown',
            subject: null,
            body_text: typeof message.text === 'string' ? message.text : '',
            status: 'unread',
            classification: 'pending',
          })
          .select()
          .single()

        if (savedMessage) {
          // Classify message
          const classification = await inboxAgent.classifyMessage(savedMessage as any)

          // If reply needed, draft reply
          if (classification === 'reply') {
            await inboxAgent.draftReply(savedMessage as any)
          }

          syncedCount++
        }
      }
    }

    return NextResponse.json({ synced: syncedCount })
  } catch (error: any) {
    console.error('Slack sync error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
