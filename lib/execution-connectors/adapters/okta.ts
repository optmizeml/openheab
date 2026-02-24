/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Okta Execution Adapter
 * 
 * Executes access management actions in Okta (strict gates required).
 */

import type { ConnectorClient, CanonicalAdapterAction } from '../types'
import { recordConnectorEvent } from '../events'

export class OktaExecutionAdapter implements ConnectorClient {
  systemName = 'okta' as const

  constructor(
    private connectionId: string,
    private accessToken: string,
    private metadata: {
      baseUrl?: string
      apiToken?: string // Okta may use API token instead of OAuth
    } = {}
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
    const rateLimit = await checkRateLimit(this.connectionId, 'okta')
    if (!rateLimit.allowed) {
      return {
        success: false,
        error: `Rate limited. Retry after ${rateLimit.retryAfter || 1} seconds`,
      }
    }

    try {
      switch (action) {
        case 'grant_access':
          return await this.grantAccess(params, options)
        case 'add_user_to_group':
          return await this.addUserToGroup(params, options)
        case 'revoke_access':
          return await this.revokeAccess(params, options)
        case 'attach_reference_note':
          return await this.attachReferenceNote(params, options)
        case 'suspend_user':
          return await this.suspendUser(params, options)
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

  private async grantAccess(
    params: Record<string, unknown>,
    options?: {
      executionEventId?: string
      receiptHash?: string
      closureBlock?: string
    }
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    return this.addUserToGroupInternal(params, options, 'grant_access')
  }

  private async addUserToGroup(
    params: Record<string, unknown>,
    options?: {
      executionEventId?: string
      receiptHash?: string
      closureBlock?: string
    }
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    return this.addUserToGroupInternal(params, options, 'add_user_to_group')
  }

  private async addUserToGroupInternal(
    params: Record<string, unknown>,
    options?: {
      executionEventId?: string
      receiptHash?: string
      closureBlock?: string
    },
    actionName: 'grant_access' | 'add_user_to_group' = 'add_user_to_group'
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    const userId = params.userId as string
    const groupId = params.groupId as string
    if (!userId || !groupId) {
      return { success: false, error: 'User ID and Group ID required' }
    }
    const baseUrl = this.metadata.baseUrl || process.env.OKTA_BASE_URL
    const apiToken = this.metadata.apiToken || process.env.OKTA_API_TOKEN
    if (!baseUrl || !apiToken) {
      return { success: false, error: 'Okta configuration missing' }
    }
    const res = await fetch(`${baseUrl}/api/v1/groups/${groupId}/users/${userId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `SSWS ${apiToken}`,
      },
    })
    if (!res.ok) {
      const error = await res.text()
      return { success: false, error: `${actionName === 'grant_access' ? 'Grant access' : 'Add user to group'} failed: ${error}` }
    }
    await recordConnectorEvent(this.connectionId, 'action_executed', {
      action: actionName,
      userId,
      groupId,
      executionEventId: options?.executionEventId,
    })
    return { success: true, externalId: userId }
  }

  private async revokeAccess(
    params: Record<string, unknown>,
    options?: {
      executionEventId?: string
      receiptHash?: string
      closureBlock?: string
    }
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    // Revoke access (strict gates enforced by execution policy)
    const userId = params.userId as string
    const groupId = params.groupId as string

    if (!userId || !groupId) {
      return { success: false, error: 'User ID and Group ID required' }
    }

    const baseUrl = this.metadata.baseUrl || process.env.OKTA_BASE_URL
    const apiToken = this.metadata.apiToken || process.env.OKTA_API_TOKEN

    if (!baseUrl || !apiToken) {
      return { success: false, error: 'Okta configuration missing' }
    }

    const res = await fetch(`${baseUrl}/api/v1/groups/${groupId}/users/${userId}`, {
      method: 'DELETE',
      headers: {
        Authorization: `SSWS ${apiToken}`,
      },
    })

    if (!res.ok && res.status !== 404) {
      // 404 is OK (user already removed)
      const error = await res.text()
      return { success: false, error: `Revoke access failed: ${error}` }
    }

    await recordConnectorEvent(this.connectionId, 'action_executed', {
      action: 'revoke_access',
      userId,
      groupId,
      executionEventId: options?.executionEventId,
    })

    return { success: true, externalId: userId }
  }

  private async attachReferenceNote(
    params: Record<string, unknown>,
    options?: {
      executionEventId?: string
      receiptHash?: string
      closureBlock?: string
    }
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    const ref = (options?.closureBlock as string) || (params.executionos_reference as string) || ''
    const baseUrl = this.metadata.baseUrl || process.env.OKTA_BASE_URL
    const apiToken = this.accessToken || this.metadata.apiToken || process.env.OKTA_API_TOKEN
    const userId = params.userId as string

    if (baseUrl && apiToken && userId && ref) {
      const res = await fetch(`${baseUrl}/api/v1/users/${userId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: this.accessToken ? `Bearer ${this.accessToken}` : `SSWS ${apiToken}`,
        },
        body: JSON.stringify({
          profile: { executionos_reference: ref.slice(0, 255) },
        }),
      })
      if (!res.ok && res.status !== 404) {
        const err = await res.text()
        return { success: false, error: err.slice(0, 200) }
      }
    }

    await recordConnectorEvent(this.connectionId, 'action_executed', {
      action: 'attach_reference_note',
      executionEventId: options?.executionEventId,
    })
    return { success: true }
  }

  private async suspendUser(
    params: Record<string, unknown>,
    options?: {
      executionEventId?: string
      receiptHash?: string
      closureBlock?: string
    }
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    const userId = params.userId as string
    if (!userId) {
      return { success: false, error: 'User ID required' }
    }
    const baseUrl = this.metadata.baseUrl || process.env.OKTA_BASE_URL
    const apiToken = this.metadata.apiToken || process.env.OKTA_API_TOKEN
    if (!baseUrl || !apiToken) {
      return { success: false, error: 'Okta configuration missing' }
    }
    const res = await fetch(`${baseUrl}/api/v1/users/${userId}/lifecycle/suspend`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `SSWS ${apiToken}`,
      },
      body: JSON.stringify({}),
    })
    if (!res.ok) {
      const error = await res.text()
      return { success: false, error: `Suspend user failed: ${error}` }
    }
    await recordConnectorEvent(this.connectionId, 'action_executed', {
      action: 'suspend_user',
      userId,
      executionEventId: options?.executionEventId,
    })
    return { success: true, externalId: userId }
  }

  async healthCheck(): Promise<{ healthy: boolean; error?: string }> {
    try {
      const baseUrl = this.metadata.baseUrl || process.env.OKTA_BASE_URL
      const token = this.accessToken || this.metadata.apiToken || process.env.OKTA_API_TOKEN

      if (!baseUrl || !token) {
        return { healthy: false, error: 'Okta configuration missing' }
      }

      const isOAuth = !!this.accessToken
      const authHeader = isOAuth ? `Bearer ${this.accessToken}` : `SSWS ${token}`

      const res = await fetch(`${baseUrl}/api/v1/users?limit=1`, {
        headers: { Authorization: authHeader },
      })

      if (!res.ok) {
        return { healthy: false, error: `Health check failed: ${res.status}` }
      }

      const data = (await res.json()) as unknown[]
      return { healthy: Array.isArray(data) || (data && typeof data === 'object') }
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Health check failed'
      return { healthy: false, error: msg }
    }
  }
}
