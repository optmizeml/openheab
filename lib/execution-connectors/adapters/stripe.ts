/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Stripe Execution Adapter
 * 
 * Executes actions in Stripe (invoices, customers, metadata).
 * Uses OAuth Connect or restricted API key (AEAD encrypted).
 */

import type { ConnectorClient, CanonicalAdapterAction } from '../types'
import { recordConnectorEvent } from '../events'

export class StripeExecutionAdapter implements ConnectorClient {
  systemName = 'stripe' as const

  constructor(
    private connectionId: string,
    private apiKey: string, // OAuth access token or restricted API key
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
    const rateLimit = await checkRateLimit(this.connectionId, 'stripe')
    if (!rateLimit.allowed) {
      return {
        success: false,
        error: `Rate limited. Retry after ${rateLimit.retryAfter || 1} seconds`,
      }
    }

    try {
      switch (action) {
        case 'add_internal_note':
          // Add metadata to customer/invoice (non-destructive, safe)
          return await this.addMetadata(params, options)
        case 'update_field':
          // Mark invoice as uncollectible (only if execution policy allows)
          return await this.markUncollectible(params, options)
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

  /**
   * Add metadata to customer or invoice (non-destructive, safe).
   */
  private async addMetadata(
    params: Record<string, unknown>,
    options?: {
      executionEventId?: string
      receiptHash?: string
      closureBlock?: string
    }
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    const resourceType = params.resourceType as 'customer' | 'invoice'
    const resourceId = params.resourceId as string
    const metadata = params.metadata as Record<string, string>

    if (!resourceType || !resourceId || !metadata) {
      return { success: false, error: 'resourceType, resourceId, and metadata required' }
    }

    try {
      const url =
        resourceType === 'customer'
          ? `https://api.stripe.com/v1/customers/${resourceId}`
          : `https://api.stripe.com/v1/invoices/${resourceId}`

      const formData = new URLSearchParams()
      Object.entries(metadata).forEach(([key, value]) => {
        formData.append(`metadata[${key}]`, value)
      })

      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: formData.toString(),
      })

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}))
        return {
          success: false,
          error: `Stripe API error: ${res.status} ${errorData.error?.message || res.statusText}`,
        }
      }

      await recordConnectorEvent(this.connectionId, 'action_executed', {
        action: 'add_internal_note',
        executionEventId: options?.executionEventId,
      })

      return { success: true, externalId: resourceId }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }

  /**
   * Mark invoice as uncollectible (only if execution policy allows).
   */
  private async markUncollectible(
    params: Record<string, unknown>,
    options?: {
      executionEventId?: string
      receiptHash?: string
      closureBlock?: string
    }
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    const invoiceId = params.invoiceId as string

    if (!invoiceId) {
      return { success: false, error: 'invoiceId required' }
    }

    try {
      const res = await fetch(`https://api.stripe.com/v1/invoices/${invoiceId}/mark_uncollectible`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      })

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}))
        return {
          success: false,
          error: `Stripe API error: ${res.status} ${errorData.error?.message || res.statusText}`,
        }
      }

      await recordConnectorEvent(this.connectionId, 'action_executed', {
        action: 'update_field',
        executionEventId: options?.executionEventId,
      })

      return { success: true, externalId: invoiceId }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }

  /**
   * List recent invoices (read-only test).
   */
  async listInvoices(limit: number = 10): Promise<{
    invoices: Array<{ id: string; amount_due: number; status: string }>
    error?: string
  }> {
    try {
      const res = await fetch(
        `https://api.stripe.com/v1/invoices?limit=${limit}`,
        {
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
          },
        }
      )

      if (!res.ok) {
        return { invoices: [], error: `Failed: ${res.status}` }
      }

      const data = await res.json()
      return {
        invoices: (data.data || []).map((inv: any) => ({
          id: inv.id,
          amount_due: inv.amount_due,
          status: inv.status,
        })),
      }
    } catch (error: any) {
      return { invoices: [], error: error.message }
    }
  }

  async healthCheck(): Promise<{ healthy: boolean; error?: string }> {
    try {
      // Test Stripe API access (list invoices with limit 1)
      const res = await fetch('https://api.stripe.com/v1/invoices?limit=1', {
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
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
