/**
 * Slack Notifications
 * 
 * Send Slack notifications via Slack API
 */

import { createClient } from '@/lib/supabase/server'
import { SlackConnector } from '@/lib/connectors/native/slack'

export interface SlackNotificationOptions {
  userId: string
  text: string
  blocks?: any[]
  channel?: string // Override default channel
}

/**
 * Send Slack notification
 */
export async function sendSlackNotification(
  options: SlackNotificationOptions
): Promise<string> {
  const supabase = await createClient()

  // Get user's Slack connection
  const { data: connection } = await supabase
    .from('oauth_connections')
    .select('*')
    .eq('user_id', options.userId)
    .eq('provider', 'slack')
    .eq('status', 'active')
    .single()

  if (!connection) {
    throw new Error('Slack not connected for user')
  }

  // Get Slack client using WebClient directly
  const { WebClient } = await import('@slack/web-api')
  const client = new WebClient(connection.access_token)

  // Get default channel from user preferences or use DM
  const channel = options.channel || connection.metadata?.default_channel || connection.metadata?.user_id

  // Send message
  const result = await client.chat.postMessage({
    channel,
    text: options.text,
    blocks: options.blocks,
  })

  if (!result.ok) {
    throw new Error(`Slack API error: ${result.error || 'Unknown error'}`)
  }

  return result.ts || 'unknown'
}
