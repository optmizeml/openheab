/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Salesforce Execution Adapter
 *
 * Test (read-only): query current user / limits
 * Non-destructive: add Case comment
 * Gated destructive: close Case (only if execution policy allows)
 */

import type { ConnectorClient, CanonicalAdapterAction } from '../types'
import { recordConnectorEvent } from '../events'

export class SalesforceExecutionAdapter implements ConnectorClient {
  systemName = 'salesforce' as const

  constructor(
    private connectionId: string,
    private accessToken: string,
    private metadata: { instanceUrl?: string } = {}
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
    const { checkRateLimit } = await import('../rate-limiter')
    const rateLimit = await checkRateLimit(this.connectionId, 'salesforce')
    if (!rateLimit.allowed) {
      return {
        success: false,
        error: `Rate limited. Retry after ${rateLimit.retryAfter || 1} seconds`,
      }
    }

    try {
      switch (action) {
        case 'comment':
          return await this.addCaseComment(params, options)
        case 'close_ticket':
          return await this.closeCase(params, options)
        case 'set_case_owner':
          return await this.setCaseOwner(params, options)
        case 'set_case_status':
          return await this.setCaseStatus(params, options)
        default:
          return { success: false, error: `Action not supported: ${action}` }
      }
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Unknown error'
      await recordConnectorEvent(this.connectionId, 'action_failed', {
        action,
        error: msg,
      })
      return { success: false, error: msg }
    }
  }

  private getBaseUrl(): string {
    return (this.metadata as { instanceUrl?: string; instance_url?: string }).instance_url
      || (this.metadata as { instanceUrl?: string }).instanceUrl
      || ''
  }

  private async addCaseComment(
    params: Record<string, unknown>,
    options?: {
      executionEventId?: string
      receiptHash?: string
      closureBlock?: string
    }
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    const caseId = params.caseId as string
    const body = (params.comment as string) || options?.closureBlock || ''

    if (!caseId || !body) {
      return { success: false, error: 'Case ID and comment required' }
    }

    const baseUrl = this.getBaseUrl()
    if (!baseUrl) {
      return { success: false, error: 'Salesforce instance URL missing' }
    }

    const res = await fetch(`${baseUrl}/services/data/v59.0/sobjects/CaseComment`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.accessToken}`,
      },
      body: JSON.stringify({
        ParentId: caseId,
        CommentBody: body,
        IsPublished: true,
      }),
    })

    if (!res.ok) {
      const errText = await res.text()
      return { success: false, error: `Case comment failed: ${errText.slice(0, 200)}` }
    }

    const result = (await res.json()) as { id: string }
    await recordConnectorEvent(this.connectionId, 'action_executed', {
      action: 'comment',
      executionEventId: options?.executionEventId,
      externalId: result.id,
    })
    return { success: true, externalId: result.id }
  }

  private async closeCase(
    params: Record<string, unknown>,
    _options?: {
      executionEventId?: string
      receiptHash?: string
      closureBlock?: string
    }
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    const caseId = params.caseId as string
    if (!caseId) {
      return { success: false, error: 'Case ID required' }
    }

    const baseUrl = this.getBaseUrl()
    if (!baseUrl) {
      return { success: false, error: 'Salesforce instance URL missing' }
    }

    const res = await fetch(`${baseUrl}/services/data/v59.0/sobjects/Case/${caseId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.accessToken}`,
      },
      body: JSON.stringify({ Status: 'Closed' }),
    })

    if (!res.ok) {
      const errText = await res.text()
      return { success: false, error: `Close case failed: ${errText.slice(0, 200)}` }
    }

    await recordConnectorEvent(this.connectionId, 'action_executed', {
      action: 'close_ticket',
      executionEventId: _options?.executionEventId,
      externalId: caseId,
    })
    return { success: true, externalId: caseId }
  }

  private async setCaseOwner(
    params: Record<string, unknown>,
    options?: {
      executionEventId?: string
      receiptHash?: string
      closureBlock?: string
    }
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    const caseId = params.caseId as string
    const ownerId = params.ownerId as string
    if (!caseId || !ownerId) {
      return { success: false, error: 'Case ID and ownerId required' }
    }
    const baseUrl = this.getBaseUrl()
    if (!baseUrl) {
      return { success: false, error: 'Salesforce instance URL missing' }
    }
    const res = await fetch(`${baseUrl}/services/data/v59.0/sobjects/Case/${caseId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.accessToken}`,
      },
      body: JSON.stringify({ OwnerId: ownerId }),
    })
    if (!res.ok) {
      const errText = await res.text()
      return { success: false, error: `Set case owner failed: ${errText.slice(0, 200)}` }
    }
    await recordConnectorEvent(this.connectionId, 'action_executed', {
      action: 'set_case_owner',
      executionEventId: options?.executionEventId,
      externalId: caseId,
    })
    return { success: true, externalId: caseId }
  }

  private async setCaseStatus(
    params: Record<string, unknown>,
    options?: {
      executionEventId?: string
      receiptHash?: string
      closureBlock?: string
    }
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    const caseId = params.caseId as string
    const status = params.status as string
    if (!caseId || !status) {
      return { success: false, error: 'Case ID and status required' }
    }
    const baseUrl = this.getBaseUrl()
    if (!baseUrl) {
      return { success: false, error: 'Salesforce instance URL missing' }
    }
    const res = await fetch(`${baseUrl}/services/data/v59.0/sobjects/Case/${caseId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.accessToken}`,
      },
      body: JSON.stringify({ Status: status }),
    })
    if (!res.ok) {
      const errText = await res.text()
      return { success: false, error: `Set case status failed: ${errText.slice(0, 200)}` }
    }
    await recordConnectorEvent(this.connectionId, 'action_executed', {
      action: 'set_case_status',
      executionEventId: options?.executionEventId,
      externalId: caseId,
    })
    return { success: true, externalId: caseId }
  }

  async healthCheck(): Promise<{ healthy: boolean; error?: string }> {
    try {
      const baseUrl = this.getBaseUrl()
      if (!baseUrl) {
        return { healthy: false, error: 'Instance URL missing' }
      }

      const res = await fetch(`${baseUrl}/services/data/v59.0/query?q=${encodeURIComponent('SELECT Id FROM User LIMIT 1')}`, {
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
        },
      })

      if (!res.ok) {
        return { healthy: false, error: `Query failed: ${res.status}` }
      }

      const data = (await res.json()) as { totalSize?: number }
      return { healthy: true }
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Health check failed'
      return { healthy: false, error: msg }
    }
  }
}
