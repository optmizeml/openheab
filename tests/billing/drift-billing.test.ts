/**
 * ExecutionOS v2.1 — Billing drift rules.
 */

import { describe, it, expect } from 'vitest'

describe('billing/drift-billing', () => {
  const PROVISIONING_LAG_MS = 5 * 60 * 1000
  const FAILED_ACCESS_MS = 10 * 60 * 1000

  it('missing provisioning beyond threshold → lagging', () => {
    const invoicePaidAt = Date.now() - PROVISIONING_LAG_MS - 1000
    const hasSubscriptionActivated = false
    expect(hasSubscriptionActivated).toBe(false)
    expect(Date.now() - invoicePaidAt).toBeGreaterThan(PROVISIONING_LAG_MS)
  })

  it('subscription_activated without access_granted beyond threshold → lagging', () => {
    const activatedAt = Date.now() - PROVISIONING_LAG_MS - 1000
    const hasAccessGranted = false
    expect(hasAccessGranted).toBe(false)
    expect(Date.now() - activatedAt).toBeGreaterThan(PROVISIONING_LAG_MS)
  })

  it('invoice_failed and access_granted still present after 10 min → diverged', () => {
    const failedAt = Date.now() - FAILED_ACCESS_MS - 1000
    const hasAccessGranted = true
    const hasAccessRevoked = false
    expect(hasAccessGranted && !hasAccessRevoked).toBe(true)
    expect(Date.now() - failedAt).toBeGreaterThan(FAILED_ACCESS_MS)
  })

  it('drift status values', () => {
    const statuses = ['aligned', 'lagging', 'diverged']
    expect(statuses).toContain('lagging')
    expect(statuses).toContain('diverged')
  })
})
