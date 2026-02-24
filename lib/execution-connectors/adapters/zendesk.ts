/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Zendesk Execution Adapter
 * 
 * Executes real actions in Zendesk: add internal notes, close tickets.
 */

import type { ConnectorClient, CanonicalAdapterAction } from '../types'
import { recordConnectorEvent } from '../events'

export class ZendeskExecutionAdapter implements ConnectorClient {
  systemName = 'zendesk' as const

  constructor(
    private connectionId: string,
    private accessToken: string,
    private metadata: {
      baseUrl?: string
      email?: string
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
    const baseUrl = this.metadata.baseUrl || process.env.ZENDESK_BASE_URL
    const email = this.metadata.email || process.env.ZENDESK_EMAIL

    if (!baseUrl || !email) {
      return { success: false, error: 'Zendesk configuration missing' }
    }

    // Check rate limit
    const { checkRateLimit } = await import('../rate-limiter')
    const rateLimit = await checkRateLimit(this.connectionId, 'zendesk')
    if (!rateLimit.allowed) {
      return {
        success: false,
        error: `Rate limited. Retry after ${rateLimit.retryAfter || 1} seconds`,
      }
    }

    try {
      switch (action) {
        case 'add_internal_note':
          return await this.addInternalNote(params, options)
        case 'close_ticket':
          return await this.closeTicket(params, options)
        case 'set_tags':
          return await this.setTags(params, options)
        case 'set_assignee':
          return await this.setAssignee(params, options)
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

  private async addInternalNote(
    params: Record<string, unknown>,
    options?: {
      executionEventId?: string
      receiptHash?: string
      closureBlock?: string
    }
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    const ticketId = params.ticketId as string
    const comment = (params.comment as string) || options?.closureBlock

    if (!ticketId || !comment) {
      return { success: false, error: 'Ticket ID and comment required' }
    }

    const baseUrl = this.metadata.baseUrl || process.env.ZENDESK_BASE_URL
    const email = this.metadata.email || process.env.ZENDESK_EMAIL
    const token = this.accessToken || process.env.ZENDESK_API_TOKEN

    if (!baseUrl || !email || !token) {
      return { success: false, error: 'Zendesk configuration missing' }
    }

    const res = await fetch(`${baseUrl}/api/v2/tickets/${ticketId}.json`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${Buffer.from(`${email}/token:${token}`).toString('base64')}`,
      },
      body: JSON.stringify({
        ticket: {
          comment: {
            body: comment,
            public: false, // Internal note
          },
        },
      }),
    })

    if (!res.ok) {
      const error = await res.text()
      return { success: false, error: `Internal note failed: ${error}` }
    }

    const result = await res.json()
    await recordConnectorEvent(this.connectionId, 'action_executed', {
      action: 'add_internal_note',
      ticketId,
      executionEventId: options?.executionEventId,
    })

    return { success: true, externalId: result.ticket?.id?.toString() }
  }

  private async closeTicket(
    params: Record<string, unknown>,
    options?: {
      executionEventId?: string
      receiptHash?: string
      closureBlock?: string
    }
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    const ticketId = params.ticketId as string
    if (!ticketId) {
      return { success: false, error: 'Ticket ID required' }
    }

    const baseUrl = this.metadata.baseUrl || process.env.ZENDESK_BASE_URL
    const email = this.metadata.email || process.env.ZENDESK_EMAIL
    const token = this.accessToken || process.env.ZENDESK_API_TOKEN

    // Add closure block as internal note if provided
    if (options?.closureBlock) {
      await this.addInternalNote({ ticketId, comment: options.closureBlock }, options)
    }

    // Update ticket status to "solved"
    const res = await fetch(`${baseUrl}/api/v2/tickets/${ticketId}.json`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${Buffer.from(`${email}/token:${token}`).toString('base64')}`,
      },
      body: JSON.stringify({
        ticket: {
          status: 'solved',
        },
      }),
    })

    if (!res.ok) {
      const error = await res.text()
      return { success: false, error: `Close ticket failed: ${error}` }
    }

    await recordConnectorEvent(this.connectionId, 'action_executed', {
      action: 'close_ticket',
      ticketId,
      executionEventId: options?.executionEventId,
    })

    return { success: true, externalId: ticketId }
  }

  private async setTags(
    params: Record<string, unknown>,
    options?: { executionEventId?: string }
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    const ticketId = params.ticketId as string
    const tags = params.tags as string[]
    if (!ticketId || !Array.isArray(tags)) {
      return { success: false, error: 'Ticket ID and tags (array) required' }
    }
    const baseUrl = this.metadata.baseUrl || process.env.ZENDESK_BASE_URL
    const email = this.metadata.email || process.env.ZENDESK_EMAIL
    const token = this.accessToken || process.env.ZENDESK_API_TOKEN
    if (!baseUrl || !email || !token) {
      return { success: false, error: 'Zendesk configuration missing' }
    }
    const res = await fetch(`${baseUrl}/api/v2/tickets/${ticketId}.json`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${Buffer.from(`${email}/token:${token}`).toString('base64')}`,
      },
      body: JSON.stringify({
        ticket: { tags: tags.slice(0, 100) },
      }),
    })
    if (!res.ok) {
      const error = await res.text()
      return { success: false, error: `Set tags failed: ${error}` }
    }
    await recordConnectorEvent(this.connectionId, 'action_executed', {
      action: 'set_tags',
      ticketId,
      executionEventId: options?.executionEventId,
    })
    return { success: true, externalId: ticketId }
  }

  private async setAssignee(
    params: Record<string, unknown>,
    options?: { executionEventId?: string }
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    const ticketId = params.ticketId as string
    const assigneeId = params.assigneeId as number
    if (!ticketId || assigneeId == null) {
      return { success: false, error: 'Ticket ID and assigneeId required' }
    }
    const baseUrl = this.metadata.baseUrl || process.env.ZENDESK_BASE_URL
    const email = this.metadata.email || process.env.ZENDESK_EMAIL
    const token = this.accessToken || process.env.ZENDESK_API_TOKEN
    if (!baseUrl || !email || !token) {
      return { success: false, error: 'Zendesk configuration missing' }
    }
    const res = await fetch(`${baseUrl}/api/v2/tickets/${ticketId}.json`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${Buffer.from(`${email}/token:${token}`).toString('base64')}`,
      },
      body: JSON.stringify({
        ticket: { assignee_id: Number(assigneeId) },
      }),
    })
    if (!res.ok) {
      const error = await res.text()
      return { success: false, error: `Set assignee failed: ${error}` }
    }
    await recordConnectorEvent(this.connectionId, 'action_executed', {
      action: 'set_assignee',
      ticketId,
      executionEventId: options?.executionEventId,
    })
    return { success: true, externalId: ticketId }
  }

  async healthCheck(): Promise<{ healthy: boolean; error?: string }> {
    try {
      const baseUrl = this.metadata.baseUrl || process.env.ZENDESK_BASE_URL
      const email = this.metadata.email || process.env.ZENDESK_EMAIL
      const token = this.accessToken || process.env.ZENDESK_API_TOKEN

      const res = await fetch(`${baseUrl}/api/v2/users/me.json`, {
        headers: {
          Authorization: `Basic ${Buffer.from(`${email}/token:${token}`).toString('base64')}`,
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
