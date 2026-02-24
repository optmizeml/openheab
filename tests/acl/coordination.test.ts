/**
 * ACL — Coordination tests
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { createChain } from '@/tests/helpers/supabase-mock'
import {
  generateIntentHash,
  roundToIntentBucket,
  broadcastIntent,
  getActiveIntentsForSubject,
} from '@/lib/coordination/intent-broadcast'
import { detectConflicts } from '@/lib/coordination/conflict-detector'
import { generateCoordinationSignal } from '@/lib/coordination/signal'
import { recordCoordinationOutcome } from '@/lib/coordination/outcomes'

describe('Autonomous Coordination Layer', () => {
  let supabase: ReturnType<typeof createChain>

  beforeEach(() => {
    supabase = createChain()
  })

  it('generates deterministic intent hash', () => {
    const hash1 = generateIntentHash({
      organizationId: 'org-1',
      subjectFingerprint: 'fp-123',
      desiredState: 'completed',
      timestampBucket: '2024-01-01T12:00:00Z',
    })
    const hash2 = generateIntentHash({
      organizationId: 'org-1',
      subjectFingerprint: 'fp-123',
      desiredState: 'completed',
      timestampBucket: '2024-01-01T12:00:00Z',
    })
    expect(hash1).toBe(hash2)
  })

  it('rounds timestamp to 5-minute bucket', () => {
    const date = new Date('2024-01-01T12:03:45Z')
    const bucket = roundToIntentBucket(date)
    expect(bucket).toBe('2024-01-01T12:00:00.000Z')
  })

  it('broadcasts intent', async () => {
    const intentHash = await broadcastIntent({
      organizationId: 'org-1',
      subjectType: 'task',
      subjectFingerprint: 'fp-123',
      desiredState: 'completed',
      initiatingBehaviorMode: 'assisted',
      confidenceLevel: 0.8,
      coordinationPreference: 'align',
    })

    expect(intentHash).toBeTruthy()
    const insert = supabase.from('public_intents').upsert.mock.calls[0]
    expect(insert[0]).toMatchObject({
      subject_type: 'task',
      subject_fingerprint: 'fp-123',
      desired_state: 'completed',
      coordination_preference: 'align',
    })
  })

  it('detects no conflict when no other intents', async () => {
    supabase.from('public_intents').select.mockResolvedValue({
      data: [],
      error: null,
    })

    const result = await detectConflicts('task', 'fp-123', 'hash-1')
    expect(result.level).toBe('no_conflict')
  })

  it('detects conflict when incompatible states', async () => {
    supabase.from('public_intents').select.mockResolvedValue({
      data: [
        {
          intent_hash: 'hash-1',
          organization_fingerprint: 'org-1',
          subject_type: 'task',
          subject_fingerprint: 'fp-123',
          desired_state: 'open',
          initiating_behavior_mode: 'assisted',
          expires_at: new Date(Date.now() + 60000).toISOString(),
          confidence_level: 0.8,
          coordination_preference: 'align',
          created_at: new Date().toISOString(),
          superseded_by: null,
        },
        {
          intent_hash: 'hash-2',
          organization_fingerprint: 'org-2',
          subject_type: 'task',
          subject_fingerprint: 'fp-123',
          desired_state: 'closed',
          initiating_behavior_mode: 'assisted',
          expires_at: new Date(Date.now() + 60000).toISOString(),
          confidence_level: 0.8,
          coordination_preference: 'align',
          created_at: new Date().toISOString(),
          superseded_by: null,
        },
      ],
      error: null,
    })

    supabase.from('org_reputation_cache').select.mockResolvedValue({
      data: [
        { payload_json: { reliability: { temporal_accuracy: 0.9 } } },
        { payload_json: { reliability: { temporal_accuracy: 0.9 } } },
      ],
      error: null,
    })

    supabase.from('coordination_outcomes').select.mockResolvedValue({
      data: [],
      error: null,
      count: 0,
    })

    const result = await detectConflicts('task', 'fp-123', 'hash-1')
    expect(result.level).not.toBe('no_conflict')
    expect(result.conflictingIntents.length).toBeGreaterThan(0)
  })

  it('generates coordination signal', async () => {
    supabase.from('public_intents').select.mockResolvedValue({
      data: [],
      error: null,
    })

    const signal = await generateCoordinationSignal({
      subjectType: 'task',
      subjectFingerprint: 'fp-123',
    })

    expect(signal.signal).toBe('proceed')
    expect(signal.conflictLevel).toBe('no_conflict')
  })

  it('records coordination outcome', async () => {
    supabase.from('public_intents').select.mockResolvedValue({
      data: [
        {
          intent_hash: 'hash-1',
          organization_fingerprint: 'org-1',
          subject_type: 'task',
          subject_fingerprint: 'fp-123',
          desired_state: 'completed',
          initiating_behavior_mode: 'assisted',
          expires_at: new Date(Date.now() + 60000).toISOString(),
          confidence_level: 0.8,
          coordination_preference: 'align',
          created_at: new Date().toISOString(),
          superseded_by: null,
        },
      ],
      error: null,
    })

    await recordCoordinationOutcome({
      intentHashA: 'hash-1',
      intentHashB: 'hash-2',
      outcomeType: 'conflict_occurred',
      conflictDetected: true,
    })

    const insert = supabase.from('coordination_outcomes').insert.mock.calls[0]
    expect(insert[0]).toMatchObject({
      intent_hash_a: 'hash-1',
      intent_hash_b: 'hash-2',
      outcome_type: 'conflict_occurred',
      conflict_detected: true,
    })
  })
})
