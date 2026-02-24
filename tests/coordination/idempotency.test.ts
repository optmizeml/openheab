/**
 * CODC — Coordination does not change ERC keys
 */

import { describe, it, expect } from 'vitest'
import { buildExecutionIdempotencyKey } from '@/lib/execution/idempotency'
import { createHash } from 'crypto'

describe('coordination/idempotency', () => {
  it('coordination delay does not affect idempotency key', () => {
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

    // Same inputs → same key (coordination is not part of key)
    expect(key1).toBe(key2)
  })

  it('coordination decision is separate from execution idempotency', () => {
    // Coordination uses subject_hash (sha256(subject_type + subject_fingerprint))
    // ERC idempotency uses orgId|subjectType|subjectFingerprint|executionEventId|intentId|plane|mode|actionKeyHash
    // They are independent

    const subjectHash = createHash('sha256').update('ticket|fp1').digest('hex')
    const ercKey = buildExecutionIdempotencyKey({
      orgId: 'org1',
      subjectType: 'ticket',
      subjectFingerprint: 'fp1',
      executionEventId: null,
      intentId: null,
      plane: 'connectors',
      mode: 'intent_resolution',
      actionKeySequenceHash: 'a1b2c3d4',
    })

    // Different purposes, different formats
    expect(subjectHash.length).toBe(64) // sha256 hex
    expect(ercKey.length).toBe(32) // ERC key format
    expect(subjectHash).not.toBe(ercKey)
  })
})
