/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Slack Execution Adapter
 * 
 * Executes real actions in Slack: post messages.
 */

import type { ConnectorClient, CanonicalAdapterAction } from '../types'
import { recordConnectorEvent } from '../events'

export class SlackExecutionAdapter implements ConnectorClient {
  systemName = 'slack' as const

  constructor(
    private connectionId: string,
    private accessToken: string,
    private metadata: {
      webhookUrl?: string
      channelId?: string
    }
  ) {}

  async executeAction(
    action: CanonicalAdapterAction,
    params: Record<string, unknown>,
    options?: {
      executionEventId?: string
      receiptHash?: string
      closureBlock?: string
    }
  ): Promise<{
    success: boolean
    externalId?: string
    error?: string
  }> {
    // Check rate limit
    const { checkRateLimit } = await import('../rate-limiter')
    const rateLimit = await checkRateLimit(this.connectionId, 'slack')
    if (!rateLimit.allowed) {
      return {
        success: false,
        error: `Rate limited. Retry after ${rateLimit.retryAfter || 1} seconds`,
      }
    }

    try {
      switch (action) {
        case 'post_message':
          return await this.postMessage(params, options)
        case 'add_reaction':
          return await this.addReaction(params, options)
        case 'reply_in_thread':
          return await this.replyInThread(params, options)
        default:
          return { success: false, error: `Action not supported: ${action}` }
      }
    } catch (error: any) {
      await recordConnectorEvent(this.connectionId, 'action_failed', {
        action,
        error: error.message,
      })
      return { success: false, error: error.message }
    }
  }

  private async postMessage(
    params: Record<string, unknown>,
    options?: {
      executionEventId?: string
      receiptHash?: string
      closureBlock?: string
    }
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    const channelId = (params.channelId as string) || this.metadata.channelId
    const text = (params.text as string) || options?.closureBlock

    if (!channelId || !text) {
      return { success: false, error: 'Channel ID and text required' }
    }

    // Use webhook if available, otherwise use OAuth token
    if (this.metadata.webhookUrl) {
      const res = await fetch(this.metadata.webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          channel: channelId,
          text,
          unfurl_links: true,
        }),
      })

      if (!res.ok) {
        const error = await res.text()
        return { success: false, error: `Post message failed: ${error}` }
      }

      await recordConnectorEvent(this.connectionId, 'action_executed', {
        action: 'post_message',
        channelId,
        executionEventId: options?.executionEventId,
      })

      return { success: true, externalId: channelId }
    } else {
      // Use Slack Web API with OAuth token
      const res = await fetch('https://slack.com/api/chat.postMessage', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.accessToken}`,
        },
        body: JSON.stringify({
          channel: channelId,
          text,
          unfurl_links: true,
        }),
      })

      if (!res.ok) {
        const error = await res.text()
        return { success: false, error: `Post message failed: ${error}` }
      }

      const result = await res.json()
      if (!result.ok) {
        return { success: false, error: result.error || 'Post message failed' }
      }

      await recordConnectorEvent(this.connectionId, 'action_executed', {
        action: 'post_message',
        channelId,
        messageTs: result.ts,
        executionEventId: options?.executionEventId,
      })

      return { success: true, externalId: result.ts }
    }
  }

  private async addReaction(
    params: Record<string, unknown>,
    options?: { executionEventId?: string }
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    const channelId = (params.channelId as string) || this.metadata.channelId
    const timestamp = params.timestamp as string
    const name = (params.name as string) || (params.emoji as string)
    if (!channelId || !timestamp || !name) {
      return { success: false, error: 'channelId, timestamp, and name (emoji) required' }
    }
    const res = await fetch('https://slack.com/api/reactions.add', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.accessToken}`,
      },
      body: JSON.stringify({
        channel: channelId,
        timestamp,
        name: name.replace(/^:/, '').replace(/:$/, ''),
      }),
    })
    const result = await res.json()
    if (!result.ok) {
      return { success: false, error: result.error || 'Add reaction failed' }
    }
    await recordConnectorEvent(this.connectionId, 'action_executed', {
      action: 'add_reaction',
      channelId,
      timestamp,
      name,
      executionEventId: options?.executionEventId,
    })
    return { success: true, externalId: `${channelId}-${timestamp}-${name}` }
  }

  private async replyInThread(
    params: Record<string, unknown>,
    options?: {
      executionEventId?: string
      closureBlock?: string
    }
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    const channelId = (params.channelId as string) || this.metadata.channelId
    const threadTs = params.threadTs as string
    const text = (params.text as string) || options?.closureBlock
    if (!channelId || !threadTs || !text) {
      return { success: false, error: 'channelId, threadTs, and text (or closureBlock) required' }
    }
    const res = await fetch('https://slack.com/api/chat.postMessage', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.accessToken}`,
      },
      body: JSON.stringify({
        channel: channelId,
        thread_ts: threadTs,
        text,
      }),
    })
    const result = await res.json()
    if (!result.ok) {
      return { success: false, error: result.error || 'Reply in thread failed' }
    }
    await recordConnectorEvent(this.connectionId, 'action_executed', {
      action: 'reply_in_thread',
      channelId,
      threadTs,
      executionEventId: options?.executionEventId,
    })
    return { success: true, externalId: result.ts }
  }

  async healthCheck(): Promise<{ healthy: boolean; error?: string }> {
    try {
      const res = await fetch('https://slack.com/api/auth.test', {
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
        },
      })

      if (!res.ok) {
        return { healthy: false, error: `Health check failed: ${res.status}` }
      }

      const result = await res.json()
      if (!result.ok) {
        return { healthy: false, error: result.error || 'Health check failed' }
      }

      return { healthy: true }
    } catch (error: any) {
      return { healthy: false, error: error.message }
    }
  }
}
