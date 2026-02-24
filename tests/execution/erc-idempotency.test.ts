/**
 * Execution Reliability Contract (ERC) — Idempotency Tests
 * 
 * Tests for unified idempotency key claiming across planes.
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { buildExecutionIdempotencyKey, isValidIdempotencyKey } from '@/lib/execution/idempotency'
import { claimIdempotencyKey } from '@/lib/execution/idempotency-claim'
import { createServiceClient } from '@/lib/supabase/service'

describe('ERC Idempotency', () => {
  const orgId = '00000000-0000-0000-0000-000000000001'
  const supabase = createServiceClient()

  beforeEach(async () => {
    // Clean up test data
    await supabase
      .from('execution_idempotency_keys')
      .delete()
      .eq('organization_id', orgId)
  })

  describe('buildExecutionIdempotencyKey', () => {
    it('generates 32-character hex key', () => {
      const key = buildExecutionIdempotencyKey({
        orgId,
        subjectType: 'invoice',
        subjectFingerprint: 'inv-123',
        executionEventId: null,
        intentId: null,
        plane: 'connectors',
        mode: 'next',
        actionKeySequenceHash: null,
      })

      expect(key).toHaveLength(32)
      expect(isValidIdempotencyKey(key)).toBe(true)
    })

    it('generates same key for same inputs', () => {
      const input = {
        orgId,
        subjectType: 'invoice',
        subjectFingerprint: 'inv-123',
        executionEventId: null,
        intentId: null,
        plane: 'connectors' as const,
        mode: 'next' as const,
        actionKeySequenceHash: null,
      }

      const key1 = buildExecutionIdempotencyKey(input)
      const key2 = buildExecutionIdempotencyKey(input)

      expect(key1).toBe(key2)
    })

    it('generates different keys for different planes', () => {
      const baseInput = {
        orgId,
        subjectType: 'invoice',
        subjectFingerprint: 'inv-123',
        executionEventId: null,
        intentId: null,
        mode: 'next' as const,
        actionKeySequenceHash: null,
      }

      const keyConnectors = buildExecutionIdempotencyKey({ ...baseInput, plane: 'connectors' })
      const keySidecar = buildExecutionIdempotencyKey({ ...baseInput, plane: 'sidecar' })

      expect(keyConnectors).not.toBe(keySidecar)
    })
  })

  describe('claimIdempotencyKey', () => {
    it('claims key successfully on first attempt', async () => {
      const key = buildExecutionIdempotencyKey({
        orgId,
        subjectType: 'invoice',
        subjectFingerprint: 'inv-123',
        executionEventId: null,
        intentId: null,
        plane: 'connectors',
        mode: 'next',
        actionKeySequenceHash: null,
      })

      const result = await claimIdempotencyKey(supabase, orgId, key, 'connectors')

      expect(result.claimed).toBe(true)
    })

    it('rejects duplicate claim from same plane', async () => {
      const key = buildExecutionIdempotencyKey({
        orgId,
        subjectType: 'invoice',
        subjectFingerprint: 'inv-123',
        executionEventId: null,
        intentId: null,
        plane: 'connectors',
        mode: 'next',
        actionKeySequenceHash: null,
      })

      const first = await claimIdempotencyKey(supabase, orgId, key, 'connectors')
      expect(first.claimed).toBe(true)

      const second = await claimIdempotencyKey(supabase, orgId, key, 'connectors')
      expect(second.claimed).toBe(false)
      expect(second.existingSource).toBe('connectors')
    })

    it('rejects duplicate claim from different plane', async () => {
      const key = buildExecutionIdempotencyKey({
        orgId,
        subjectType: 'invoice',
        subjectFingerprint: 'inv-123',
        executionEventId: null,
        intentId: null,
        plane: 'connectors',
        mode: 'next',
        actionKeySequenceHash: null,
      })

      const first = await claimIdempotencyKey(supabase, orgId, key, 'connectors')
      expect(first.claimed).toBe(true)

      const second = await claimIdempotencyKey(supabase, orgId, key, 'sidecar')
      expect(second.claimed).toBe(false)
      expect(second.existingSource).toBe('connectors')
    })
  })
})
