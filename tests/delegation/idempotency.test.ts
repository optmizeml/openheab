/**
 * MDCE — No duplicate execution across cycles (idempotency key stability)
 */

import { describe, it, expect } from 'vitest'
import { buildExecutionIdempotencyKey } from '@/lib/execution/idempotency'
import { createHash } from 'crypto'

describe('delegation/idempotency', () => {
  it('same session + step produces same idempotency key', () => {
    const input = {
      orgId: 'org1',
      subjectType: 'ticket',
      subjectFingerprint: 'fp1',
      executionEventId: null as string | null,
      intentId: 'intent1' as string | null,
      plane: 'connectors' as const,
      mode: 'intent_resolution' as const,
      actionKeySequenceHash: createHash('sha256').update('repair_drift').digest('hex').slice(0, 16),
    }
    const key1 = buildExecutionIdempotencyKey(input)
    const key2 = buildExecutionIdempotencyKey(input)
    expect(key1).toBe(key2)
  })

  it('different action key produces different idempotency key', () => {
    const base = {
      orgId: 'org1',
      subjectType: 'ticket',
      subjectFingerprint: 'fp1',
      executionEventId: null as string | null,
      intentId: null as string | null,
      plane: 'connectors' as const,
      mode: 'intent_resolution' as const,
    }
    const keyA = buildExecutionIdempotencyKey({
      ...base,
      actionKeySequenceHash: createHash('sha256').update('comment').digest('hex').slice(0, 16),
    })
    const keyB = buildExecutionIdempotencyKey({
      ...base,
      actionKeySequenceHash: createHash('sha256').update('repair_drift').digest('hex').slice(0, 16),
    })
    expect(keyA).not.toBe(keyB)
  })

  it('idempotency key is 32 hex chars', () => {
    const key = buildExecutionIdempotencyKey({
      orgId: 'org1',
      subjectType: 'ticket',
      subjectFingerprint: 'fp1',
      executionEventId: null,
      intentId: null,
      plane: 'connectors',
      mode: 'intent_resolution',
      actionKeySequenceHash: 'a1b2c3d4e5f67890',
    })
    expect(key).toMatch(/^[a-f0-9]{32}$/)
  })
})
