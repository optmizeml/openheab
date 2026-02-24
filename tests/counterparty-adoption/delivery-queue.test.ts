/**
 * COUNTERPARTY ADOPTION LAYER — Delivery queue tests
 * Retry schedule, payload builder, idempotency key format.
 */

import { describe, it, expect } from 'vitest'
import {
  backoffMs,
  buildDeliveryPayload,
  deliveryIdempotencyKey,
} from '@/lib/deliveries/queue'

describe('Delivery retry schedule', () => {
  it('backoff increases exponentially and caps', () => {
    const cap = 30 * 60 * 1000
    const b0 = backoffMs(0)
    const b1 = backoffMs(1)
    const b2 = backoffMs(2)
    const b10 = backoffMs(10)
    expect(b0).toBeGreaterThan(0)
    expect(b1).toBeGreaterThan(b0)
    expect(b2).toBeGreaterThan(b1)
    expect(b10).toBeLessThanOrEqual(cap)
  })
})

describe('Delivery payload and idempotency', () => {
  it('buildDeliveryPayload includes type, organizationId, subject, data, occurredAt', () => {
    const payload = buildDeliveryPayload(
      'authority.subscription',
      'org-1',
      { type: 'invoice', fingerprint: 'fp-1' },
      { state: 'valid', confidence: 0.9 }
    )
    expect(payload.type).toBe('authority.subscription')
    expect(payload.organizationId).toBe('org-1')
    expect(payload.subject).toEqual({ type: 'invoice', fingerprint: 'fp-1' })
    expect(payload.data).toEqual({ state: 'valid', confidence: 0.9 })
    expect(payload.occurredAt).toBeDefined()
  })

  it('deliveryIdempotencyKey is deterministic for same inputs', () => {
    const key1 = deliveryIdempotencyKey(
      'authority.subscription',
      'org-1',
      'invoice',
      'fp-1',
      { state: 'valid' },
      '2025-02-07T12:00:00.000Z'
    )
    const key2 = deliveryIdempotencyKey(
      'authority.subscription',
      'org-1',
      'invoice',
      'fp-1',
      { state: 'valid' },
      '2025-02-07T12:00:00.000Z'
    )
    expect(key1).toBe(key2)
    expect(key1).toContain('authority.subscription:org-1:invoice:fp-1:')
  })
})
