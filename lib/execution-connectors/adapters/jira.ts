/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Jira Execution Adapter
 * 
 * Executes real actions in Jira: close tickets, add comments, update fields, transition issues.
 */

import type { ConnectorClient, CanonicalAdapterAction } from '../types'
import { createClient } from '@/lib/supabase/server'
import { recordConnectorEvent } from '../events'
import { renderClosureBlock } from '@/lib/proof-propagation/render-closure-block'

export class JiraExecutionAdapter implements ConnectorClient {
  systemName = 'jira' as const

  constructor(
    private connectionId: string,
    private accessToken: string,
    private metadata: {
      baseUrl?: string
      issueKey?: string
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
    const baseUrl = this.metadata.baseUrl || process.env.JIRA_BASE_URL
    if (!baseUrl) {
      return { success: false, error: 'Jira base URL not configured' }
    }

    // Check rate limit
    const { checkRateLimit } = await import('../rate-limiter')
    const rateLimit = await checkRateLimit(this.connectionId, 'jira')
    if (!rateLimit.allowed) {
      return {
        success: false,
        error: `Rate limited. Retry after ${rateLimit.retryAfter || 1} seconds`,
      }
    }

    try {
      switch (action) {
        case 'close_ticket':
          return await this.closeTicket(params, options)
        case 'comment':
          return await this.addComment(params, options)
        case 'update_field':
          return await this.updateField(params)
        case 'transition_issue':
          return await this.transitionIssue(params)
        case 'assign_issue':
          return await this.assignIssue(params, options)
        case 'set_priority':
          return await this.setPriority(params, options)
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

  private async closeTicket(
    params: Record<string, unknown>,
    options?: {
      executionEventId?: string
      receiptHash?: string
      closureBlock?: string
    }
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    const issueKey = (params.issueKey as string) || this.metadata.issueKey
    if (!issueKey) {
      return { success: false, error: 'Issue key required' }
    }

    const baseUrl = this.metadata.baseUrl || process.env.JIRA_BASE_URL
    if (!baseUrl) {
      return { success: false, error: 'Jira base URL not configured' }
    }

    // Transition to "Done" status
    const transitionRes = await fetch(`${baseUrl}/rest/api/3/issue/${issueKey}/transitions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.accessToken}`,
      },
      body: JSON.stringify({
        transition: { id: '31' }, // "Done" transition ID (may vary by Jira instance)
      }),
    })

    if (!transitionRes.ok) {
      const error = await transitionRes.text()
      return { success: false, error: `Transition failed: ${error}` }
    }

    // Add closure block comment if provided
    if (options?.closureBlock) {
      await this.addComment(
        { issueKey, comment: options.closureBlock },
        { executionEventId: options.executionEventId }
      )
    }

    await recordConnectorEvent(this.connectionId, 'action_executed', {
      action: 'close_ticket',
      issueKey,
      executionEventId: options?.executionEventId,
    })

    return { success: true, externalId: issueKey }
  }

  private async addComment(
    params: Record<string, unknown>,
    options?: {
      executionEventId?: string
      receiptHash?: string
      closureBlock?: string
    }
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    const issueKey = (params.issueKey as string) || this.metadata.issueKey
    const comment = (params.comment as string) || options?.closureBlock
    if (!issueKey || !comment) {
      return { success: false, error: 'Issue key and comment required' }
    }

    const baseUrl = this.metadata.baseUrl || process.env.JIRA_BASE_URL
    const res = await fetch(`${baseUrl}/rest/api/3/issue/${issueKey}/comment`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.accessToken}`,
      },
      body: JSON.stringify({
        body: {
          type: 'doc',
          version: 1,
          content: [
            {
              type: 'paragraph',
              content: [
                {
                  type: 'text',
                  text: comment,
                },
              ],
            },
          ],
        },
      }),
    })

    if (!res.ok) {
      const error = await res.text()
      return { success: false, error: `Comment failed: ${error}` }
    }

    const result = await res.json()
    await recordConnectorEvent(this.connectionId, 'action_executed', {
      action: 'comment',
      issueKey,
      commentId: result.id,
      executionEventId: options?.executionEventId,
    })

    return { success: true, externalId: result.id }
  }

  private async updateField(
    params: Record<string, unknown>
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    const issueKey = (params.issueKey as string) || this.metadata.issueKey
    const fieldId = params.fieldId as string
    const value = params.value

    if (!issueKey || !fieldId || value === undefined) {
      return { success: false, error: 'Issue key, field ID, and value required' }
    }

    const baseUrl = this.metadata.baseUrl || process.env.JIRA_BASE_URL
    const res = await fetch(`${baseUrl}/rest/api/3/issue/${issueKey}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.accessToken}`,
      },
      body: JSON.stringify({
        fields: {
          [fieldId]: value,
        },
      }),
    })

    if (!res.ok) {
      const error = await res.text()
      return { success: false, error: `Field update failed: ${error}` }
    }

    await recordConnectorEvent(this.connectionId, 'action_executed', {
      action: 'update_field',
      issueKey,
      fieldId,
    })

    return { success: true, externalId: issueKey }
  }

  private async transitionIssue(
    params: Record<string, unknown>
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    const issueKey = (params.issueKey as string) || this.metadata.issueKey
    const transitionId = (params.transitionId as string) || '31' // Default to "Done"

    if (!issueKey) {
      return { success: false, error: 'Issue key required' }
    }

    const baseUrl = this.metadata.baseUrl || process.env.JIRA_BASE_URL
    const res = await fetch(`${baseUrl}/rest/api/3/issue/${issueKey}/transitions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.accessToken}`,
      },
      body: JSON.stringify({
        transition: { id: transitionId },
      }),
    })

    if (!res.ok) {
      const error = await res.text()
      return { success: false, error: `Transition failed: ${error}` }
    }

    await recordConnectorEvent(this.connectionId, 'action_executed', {
      action: 'transition_issue',
      issueKey,
      transitionId,
    })

    return { success: true, externalId: issueKey }
  }

  private async assignIssue(
    params: Record<string, unknown>,
    options?: { executionEventId?: string }
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    const issueKey = (params.issueKey as string) || this.metadata.issueKey
    const accountId = params.accountId as string
    if (!issueKey || !accountId) {
      return { success: false, error: 'Issue key and accountId required' }
    }
    const baseUrl = this.metadata.baseUrl || process.env.JIRA_BASE_URL
    const res = await fetch(`${baseUrl}/rest/api/3/issue/${issueKey}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.accessToken}`,
      },
      body: JSON.stringify({
        fields: { assignee: { accountId } },
      }),
    })
    if (!res.ok) {
      const error = await res.text()
      return { success: false, error: `Assign issue failed: ${error}` }
    }
    await recordConnectorEvent(this.connectionId, 'action_executed', {
      action: 'assign_issue',
      issueKey,
      executionEventId: options?.executionEventId,
    })
    return { success: true, externalId: issueKey }
  }

  private async setPriority(
    params: Record<string, unknown>,
    options?: { executionEventId?: string }
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    const issueKey = (params.issueKey as string) || this.metadata.issueKey
    const priorityId = params.priorityId as string
    const priorityName = params.priorityName as string
    if (!issueKey || (!priorityId && !priorityName)) {
      return { success: false, error: 'Issue key and priorityId or priorityName required' }
    }
    const baseUrl = this.metadata.baseUrl || process.env.JIRA_BASE_URL
    const body: { fields: { priority: { id?: string; name?: string } } } = {
      fields: { priority: priorityId ? { id: priorityId } : { name: priorityName } },
    }
    const res = await fetch(`${baseUrl}/rest/api/3/issue/${issueKey}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.accessToken}`,
      },
      body: JSON.stringify(body),
    })
    if (!res.ok) {
      const error = await res.text()
      return { success: false, error: `Set priority failed: ${error}` }
    }
    await recordConnectorEvent(this.connectionId, 'action_executed', {
      action: 'set_priority',
      issueKey,
      executionEventId: options?.executionEventId,
    })
    return { success: true, externalId: issueKey }
  }

  async healthCheck(): Promise<{ healthy: boolean; error?: string }> {
    try {
      const baseUrl = this.metadata.baseUrl || process.env.JIRA_BASE_URL
      const res = await fetch(`${baseUrl}/rest/api/3/myself`, {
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
