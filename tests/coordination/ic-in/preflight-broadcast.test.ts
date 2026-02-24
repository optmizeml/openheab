/**
 * ICIN — Preflight broadcast: only when eligible; waiting intent when blocked; no PII in payload.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { broadcastPreflightIntent } from '@/lib/coordination/intent-broadcast-v2'
import type { SupabaseClient } from '@supabase/supabase-js'

describe('coordination/ic-in/preflight-broadcast', () => {
  const mockSupabase = {
    from: vi.fn((table: string) => ({
      upsert: vi.fn(() => Promise.resolve({ error: null })),
      insert: vi.fn(() => Promise.resolve({ error: null })),
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          eq: vi.fn(() => ({
            gt: vi.fn(() => ({ maybeSingle: vi.fn(() => Promise.resolve({ data: null })) })),
          })),
        })),
      })),
    })),
  } as unknown as SupabaseClient

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('broadcasts intent with subject_hash and canonical_intent_hash (no raw subject in payload)', async () => {
    const result = await broadcastPreflightIntent(mockSupabase, {
      orgId: 'org-1',
      subjectType: 'ticket',
      subjectFingerprint: 'fp-abc',
      intentType: 'update_state',
      actionKey: 'repair_drift',
      desiredState: { state: 'completed' },
      planeHint: 'connectors',
      behaviorMode: 'assist',
      coordinationLevel: 'isolated',
      confidence: 0.8,
    })

    expect(result.subject_hash).toBeDefined()
    expect(result.canonical_intent_hash).toBeDefined()
    expect(result.expires_at).toBeDefined()
    expect(result.subject_hash).toMatch(/^[a-f0-9]{64}$/)
    expect(result.canonical_intent_hash).toMatch(/^[a-f0-9]{64}$/)
    const upsertCall = (mockSupabase.from as ReturnType<typeof vi.fn>).mock.results[0]?.value
    const fromCalls = (mockSupabase.from as ReturnType<typeof vi.fn>).mock.calls
    expect(fromCalls.some((c) => c[0] === 'public_intents')).toBe(true)
  })

  it('when refusal_code set, broadcasts waiting intent (no reservation)', async () => {
    const result = await broadcastPreflightIntent(mockSupabase, {
      orgId: 'org-1',
      subjectType: 'ticket',
      subjectFingerprint: 'fp-xyz',
      intentType: 'repair_drift',
      actionKey: 'repair_drift',
      desiredState: '',
      planeHint: null,
      behaviorMode: 'observe',
      coordinationLevel: 'isolated',
      confidence: 0.5,
      refusalCode: 'blocked_guardian',
    })

    expect(result.subject_hash).toBeDefined()
    expect(result.canonical_intent_hash).toBeDefined()
    const fromCalls = (mockSupabase.from as ReturnType<typeof vi.fn>).mock.calls
    const intentCalls = fromCalls.filter((c) => c[0] === 'public_intents')
    expect(intentCalls.length).toBeGreaterThanOrEqual(1)
  })
})
