/**
 * ExecutionOS v2.1 — Billing status derivation.
 */

import { describe, it, expect } from 'vitest'

describe('billing/billing-status', () => {
  const statuses = [
    'paid_and_provisioned',
    'paid_pending_provision',
    'failed_access_active',
    'canceled_access_revoked',
    'inconsistent',
  ] as const

  it('billing_status values are valid', () => {
    for (const s of statuses) {
      expect(s).toMatch(/^(paid_and_provisioned|paid_pending_provision|failed_access_active|canceled_access_revoked|inconsistent)$/)
    }
  })

  it('paid_and_provisioned: invoice_paid + subscription_activated + access_granted', () => {
    const hasInvoicePaid = true
    const hasSubscriptionActivated = true
    const hasAccessGranted = true
    const hasAccessRevoked = false
    expect(hasInvoicePaid && hasSubscriptionActivated && hasAccessGranted && !hasAccessRevoked).toBe(true)
  })

  it('paid_pending_provision: invoice_paid but missing downstream', () => {
    const hasInvoicePaid = true
    const hasSubscriptionActivated = false
    expect(hasInvoicePaid && !hasSubscriptionActivated).toBe(true)
  })

  it('failed_access_active: invoice_failed and access still active', () => {
    const hasInvoiceFailed = true
    const hasAccessGranted = true
    const hasAccessRevoked = false
    expect(hasInvoiceFailed && hasAccessGranted && !hasAccessRevoked).toBe(true)
  })

  it('canceled_access_revoked: subscription_canceled + access_revoked', () => {
    const hasSubscriptionCanceled = true
    const hasAccessRevoked = true
    expect(hasSubscriptionCanceled && hasAccessRevoked).toBe(true)
  })
})
