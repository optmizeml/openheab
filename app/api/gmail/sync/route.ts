export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { InboxAgent } from '@/lib/agents/inbox-agent'
import { google } from 'googleapis'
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
      .select('access_token, refresh_token, token_expires_at')
      .eq('user_id', user.id)
      .eq('provider', 'google')
      .single()

    if (!oauth) {
      return NextResponse.json({ error: 'Gmail not connected' }, { status: 400 })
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

    // Initialize Gmail API with token refresh
    const { getGoogleOAuthClient } = await import('@/lib/google/oauth')
    const oauth2Client = await getGoogleOAuthClient(user.id)
    const gmail = google.gmail({ version: 'v1', auth: oauth2Client })

    // Get messages
    const response = await gmail.users.messages.list({
      userId: 'me',
      maxResults: 20,
      q: 'is:unread',
    })

    const messages = response.data.messages || []
    const inboxAgent = new InboxAgent({ userId: user.id, identity: profile })

    for (const msg of messages) {
      if (!msg.id) continue

      // Get full message
      const fullMessage = await gmail.users.messages.get({
        userId: 'me',
        id: msg.id,
      })

      const payload = fullMessage.data.payload
      const headers = payload?.headers || []
      const subject = headers.find((h: any) => h.name === 'Subject')?.value || ''
      const from = headers.find((h: any) => h.name === 'From')?.value || ''
      const date = headers.find((h: any) => h.name === 'Date')?.value || ''

      // Extract body
      let bodyText = ''
      if (payload?.body?.data) {
        bodyText = Buffer.from(payload.body.data, 'base64').toString()
      } else if (payload?.parts) {
        for (const part of payload.parts) {
          if (part.mimeType === 'text/plain' && part.body?.data) {
            bodyText = Buffer.from(part.body.data, 'base64').toString()
            break
          }
        }
      }

      // Check if message already exists
      const { data: existing } = await supabase
        .from('messages')
        .select('id')
        .eq('user_id', user.id)
        .eq('channel', 'gmail')
        .eq('external_id', msg.id)
        .single()

      if (existing) continue

      // Save message
      const { data: message } = await supabase
        .from('messages')
        .insert({
          user_id: user.id,
          channel: 'gmail',
          external_id: msg.id,
          sender_email: from.match(/<(.+)>/)?.[1] || from,
          sender_name: from.replace(/<.+>/, '').trim(),
          subject,
          body_text: bodyText,
          status: 'unread',
          classification: 'pending',
        })
        .select()
        .single()

      if (message) {
        // Classify message
        const classification = await inboxAgent.classifyMessage(message as any)

        // If reply needed, draft reply
        if (classification === 'reply') {
          await inboxAgent.draftReply(message as any)
        }
      }
    }

    return NextResponse.json({ synced: messages.length })
  } catch (error: any) {
    console.error('Gmail sync error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
