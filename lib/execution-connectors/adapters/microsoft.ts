/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Microsoft Execution Adapter
 * 
 * Executes reference propagation actions in Microsoft (Teams, Outlook).
 */

import type { ConnectorClient, CanonicalAdapterAction } from '../types'
import { recordConnectorEvent } from '../events'

export class MicrosoftExecutionAdapter implements ConnectorClient {
  systemName = 'microsoft' as const

  constructor(
    private connectionId: string,
    private accessToken: string,
    private metadata: Record<string, unknown> = {}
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
    const rateLimit = await checkRateLimit(this.connectionId, 'microsoft')
    if (!rateLimit.allowed) {
      return {
        success: false,
        error: `Rate limited. Retry after ${rateLimit.retryAfter || 1} seconds`,
      }
    }

    try {
      switch (action) {
        case 'post_message':
          // Teams message or Outlook note (reference propagation)
          return await this.postReference(params, options)
        case 'attach_reference_note':
          // Outlook note attachment
          return await this.attachReferenceNote(params, options)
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

  private async postReference(
    params: Record<string, unknown>,
    options?: {
      executionEventId?: string
      receiptHash?: string
      closureBlock?: string
    }
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    // Teams message (reference only)
    const message = options?.closureBlock || (params.text as string)
    const teamId = params.teamId as string
    const channelId = params.channelId as string

    if (!teamId || !channelId) {
      return { success: false, error: 'Team ID and Channel ID required' }
    }

    const res = await fetch(
      `https://graph.microsoft.com/v1.0/teams/${teamId}/channels/${channelId}/messages`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.accessToken}`,
        },
        body: JSON.stringify({
          body: {
            contentType: 'text',
            content: message,
          },
        }),
      }
    )

    if (!res.ok) {
      const error = await res.text()
      return { success: false, error: `Teams message failed: ${error}` }
    }

    const result = await res.json()
    await recordConnectorEvent(this.connectionId, 'action_executed', {
      action: 'post_message',
      messageId: result.id,
      executionEventId: options?.executionEventId,
    })

    return { success: true, externalId: result.id }
  }

  private async attachReferenceNote(
    params: Record<string, unknown>,
    options?: {
      executionEventId?: string
      receiptHash?: string
      closureBlock?: string
    }
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    // Outlook note attachment (placeholder)
    await recordConnectorEvent(this.connectionId, 'action_executed', {
      action: 'attach_reference_note',
      executionEventId: options?.executionEventId,
    })

    return { success: true }
  }

  async healthCheck(): Promise<{ healthy: boolean; error?: string }> {
    try {
      const res = await fetch('https://graph.microsoft.com/v1.0/me', {
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
        },
      })

      if (!res.ok) {
        return { healthy: false, error: `Health check failed: ${res.status}` }
      }

      return { healthy: true }
    } catch (error: any) {
      return { healthy: false, error: error.message }
    }
  }
}
