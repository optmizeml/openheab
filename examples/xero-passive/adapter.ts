/**
 * XERO PASSIVE INTEGRATION — Adapter Implementation
 */

import type { OperationalState } from '@executionos/sdk'
import type { LocalAdapter, Checkpoint } from '@executionos/mirror-worker'
import { createHash } from 'crypto'

export class XeroAdapter implements LocalAdapter {
  private xeroTenantId: string
  private xeroAccessToken: string

  constructor() {
    this.xeroTenantId = process.env.XERO_TENANT_ID || ''
    this.xeroAccessToken = process.env.XERO_ACCESS_TOKEN || ''

    if (!this.xeroTenantId || !this.xeroAccessToken) {
      throw new Error('XERO_TENANT_ID and XERO_ACCESS_TOKEN must be set')
    }
  }

  async apply(state: OperationalState): Promise<void> {
    const { subject, state: stateValue, finality } = state

    // Map ExecutionOS state to Xero invoice status
    if (subject.type === 'invoice') {
      const xeroStatus = this.mapStateToXeroStatus(stateValue, finality)
      await this.updateInvoiceStatus(subject.fingerprint, xeroStatus)
    }
  }

  private mapStateToXeroStatus(state: string, finality: string): string {
    if (state === 'paid' && finality === 'irreversible') return 'PAID'
    if (state === 'paid') return 'AUTHORISED'
    if (state === 'invalid' || state === 'revoked') return 'VOIDED'
    return 'AUTHORISED'
  }

  private async updateInvoiceStatus(invoiceId: string, status: string): Promise<void> {
    const response = await fetch(`https://api.xero.com/api.xro/2.0/Invoices/${invoiceId}`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${this.xeroAccessToken}`,
        'Xero-tenant-id': this.xeroTenantId,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        Status: status,
      }),
    })

    if (!response.ok) {
      throw new Error(`Xero API error: ${response.statusText}`)
    }
  }

  async getCheckpoint(): Promise<Checkpoint> {
    return {
      last_execution_event_id: null,
      last_seen_timestamp: new Date(0).toISOString(),
      last_applied_hash: null,
    }
  }

  async setCheckpoint(checkpoint: Checkpoint): Promise<void> {
    // Save checkpoint
  }

  async getStateHash(): Promise<string> {
    return createHash('sha256').update('xero-state').digest('hex')
  }

  async close(): Promise<void> {
    // Cleanup
  }
}
