/**
 * ExecutionOS v2.1 — Stripe event type mapping.
 */

import { describe, it, expect } from 'vitest'
import { mapStripeEventType } from '@/lib/billing/stripe-mapping'

describe('billing/stripe-mapping', () => {
  it('invoice.paid → invoice_paid', () => {
    expect(mapStripeEventType('invoice.paid')).toBe('invoice_paid')
  })

  it('invoice.payment_failed → invoice_failed', () => {
    expect(mapStripeEventType('invoice.payment_failed')).toBe('invoice_failed')
  })

  it('customer.subscription.created → subscription_created', () => {
    expect(mapStripeEventType('customer.subscription.created')).toBe('subscription_created')
  })

  it('customer.subscription.deleted → subscription_canceled', () => {
    expect(mapStripeEventType('customer.subscription.deleted')).toBe('subscription_canceled')
  })

  it('charge.succeeded → payment_captured', () => {
    expect(mapStripeEventType('charge.succeeded')).toBe('payment_captured')
  })

  it('unmapped event returns null', () => {
    expect(mapStripeEventType('customer.updated')).toBeNull()
    expect(mapStripeEventType('unknown')).toBeNull()
  })
})
