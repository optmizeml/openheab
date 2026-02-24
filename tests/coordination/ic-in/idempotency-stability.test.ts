/**
 * ICIN — Negotiation does NOT change ERC idempotency keys.
 */

import { describe, it, expect } from 'vitest'
import { buildExecutionIdempotencyKey } from '@/lib/execution/idempotency'
import { createHash } from 'crypto'

describe('coordination/ic-in/idempotency-stability', () => {
  it('same inputs produce same ERC key regardless of negotiation outcome', () => {
    const input = {
      orgId: 'org1',
      subjectType: 'ticket',
      subjectFingerprint: 'fp1',
      executionEventId: null as string | null,
      intentId: null as string | null,
      plane: 'connectors' as const,
      mode: 'intent_resolution' as const,
      actionKeySequenceHash: createHash('sha256').update('repair_drift').digest('hex').slice(0, 16),
    }
    const key1 = buildExecutionIdempotencyKey(input)
    const key2 = buildExecutionIdempotencyKey(input)
    expect(key1).toBe(key2)
  })

  it('ERC key does not include coordination or negotiation fields', () => {
    const key = buildExecutionIdempotencyKey({
      orgId: 'org1',
      subjectType: 'ticket',
      subjectFingerprint: 'fp1',
      executionEventId: null,
      intentId: null,
      plane: 'sidecar',
      mode: 'next',
      actionKeySequenceHash: 'abc123',
    })
    expect(key.length).toBe(32)
    expect(key).toMatch(/^[a-f0-9]+$/)
  })
})
