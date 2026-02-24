/**
 * Slack Connector
 * 
 * Slack messaging operations via Slack API
 * Uses Slack OAuth and Web API
 */

import { OAuthConnector } from '../oauth-connector'
import { ConnectorActionResult, ConnectorCapability } from '../types'
import { createClient } from '@/lib/supabase/server'
import { WebClient } from '@slack/web-api'

export class SlackConnector extends OAuthConnector {
  constructor() {
    super(
      'slack',
      'Slack',
      'Messaging: Send messages, create channels',
      {
        provider: 'slack',
        scopes: ['chat:write', 'channels:write', 'channels:read', 'im:read', 'im:write', 'users:read'],
        clientId: process.env.SLACK_CLIENT_ID || '',
        clientSecret: process.env.SLACK_CLIENT_SECRET || '',
        redirectUri: process.env.SLACK_REDIRECT_URI || '',
      }
    )
  }

  protected getProviderCapabilities(): ConnectorCapability[] {
    return [
      {
        id: 'slack:post_message',
        name: 'Post Message',
        description: 'Send a message to a Slack channel or DM',
        inputSchema: {
          type: 'object',
          properties: {
            channel: { type: 'string', description: 'Channel ID or name' },
            text: { type: 'string', description: 'Message text' },
            blocks: { type: 'array', description: 'Slack block kit blocks' },
            thread_ts: { type: 'string', description: 'Thread timestamp to reply to' },
          },
          required: ['channel', 'text'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            ts: { type: 'string' },
            channel: { type: 'string' },
          },
        },
        riskLevel: 'low' as const,
        requiresApproval: false,
      },
      {
        id: 'slack:create_channel',
        name: 'Create Channel',
        description: 'Create a new Slack channel',
        inputSchema: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'Channel name' },
            is_private: { type: 'boolean', default: false },
          },
          required: ['name'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            channel: { type: 'object' },
          },
        },
        riskLevel: 'medium' as const,
        requiresApproval: true,
      },
      {
        id: 'slack:list_channels',
        name: 'List Channels',
        description: 'List all accessible Slack channels',
        inputSchema: {
          type: 'object',
          properties: {
            types: { type: 'string', default: 'public_channel,private_channel' },
          },
        },
        outputSchema: {
          type: 'object',
          properties: {
            channels: { type: 'array' },
          },
        },
        riskLevel: 'low' as const,
        requiresApproval: false,
      },
    ]
  }

  private async getSlackClient(userId: string): Promise<WebClient> {
    const supabase = await createClient()
    const { data: oauth } = await supabase
      .from('oauth_connections')
      .select('access_token')
      .eq('user_id', userId)
      .eq('provider', 'slack')
      .single()

    if (!oauth || !oauth.access_token) {
      throw new Error('Slack not connected. Please connect in account settings.')
    }

    return new WebClient(oauth.access_token)
  }

  protected async executeProviderAction(
    userId: string,
    action: string,
    payload: any
  ): Promise<any> {
    const client = await this.getSlackClient(userId)

    switch (action) {
      case 'slack:post_message':
        return await this.postMessage(client, payload)
      case 'slack:create_channel':
        return await this.createChannel(client, payload)
      case 'slack:list_channels':
        return await this.listChannels(client, payload)
      default:
        throw new Error(`Unknown action: ${action}`)
    }
  }

  private async postMessage(
    client: WebClient,
    params: {
      channel: string
      text: string
      blocks?: any[]
      thread_ts?: string
    }
  ): Promise<ConnectorActionResult> {
    const response = await client.chat.postMessage({
      channel: params.channel,
      text: params.text,
      blocks: params.blocks,
      thread_ts: params.thread_ts,
    })

    if (!response.ok) {
      throw new Error(`Slack API error: ${response.error || 'Unknown error'}`)
    }

    return {
      success: true,
      result: {
        ts: response.ts,
        channel: response.channel,
        proof: {
          type: 'action_result',
          value: JSON.stringify({ ts: response.ts, channel: response.channel }),
          timestamp: new Date().toISOString(),
          description: `Message sent to ${params.channel}`,
        },
      },
    }
  }

  private async createChannel(
    client: WebClient,
    params: {
      name: string
      is_private?: boolean
    }
  ): Promise<ConnectorActionResult> {
    const response = await client.conversations.create({
      name: params.name,
      is_private: params.is_private || false,
    })

    if (!response.ok) {
      throw new Error(`Slack API error: ${response.error || 'Unknown error'}`)
    }

    return {
      success: true,
      result: {
        channel: response.channel,
        proof: {
          type: 'action_result',
          value: JSON.stringify({ channelId: response.channel?.id, name: params.name }),
          timestamp: new Date().toISOString(),
          description: `Channel created: ${params.name}`,
        },
      },
    }
  }

  private async listChannels(
    client: WebClient,
    params?: {
      types?: string
    }
  ): Promise<ConnectorActionResult> {
    const response = await client.conversations.list({
      types: params?.types || 'public_channel,private_channel',
      limit: 1000,
    })

    if (!response.ok) {
      throw new Error(`Slack API error: ${response.error || 'Unknown error'}`)
    }

    return {
      success: true,
      result: {
        channels: response.channels || [],
      },
    }
  }

  // Note: postMessage method removed - use executeProviderAction instead
  // This method signature was for backward compatibility but requires userId context
}

export async function getSlackClient(userId: string): Promise<SlackConnector | null> {
  const connector = new SlackConnector()
  const health = await connector.healthCheck(userId)
  return health.healthy ? connector : null
}
