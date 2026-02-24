/**
 * ExecutionOS v2.3 — Replay determinism. Same inputs => same recomputed state.
 */

import { describe, it, expect, vi } from 'vitest'
import { recomputeSubjectState } from '@/lib/replay/recompute-subject'

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: () => mockSupabase,
}))

const mockSupabase = {
  from: (table: string) => ({
    select: (_cols: string) => ({
      eq: () => {
        const thenable = {
          then(f: (v: { data: unknown }) => void) {
            if (table === 'subject_role_memory' || table === 'causal_links')
              queueMicrotask(() => f({ data: [] }))
            return thenable
          },
          catch: () => thenable,
          maybeSingle: () =>
            Promise.resolve({
              data: table === 'cross_org_subjects' ? { coordination_level: 'isolated' } : null,
            }),
          order: () => ({
            limit: () =>
              Promise.resolve({
                data: table === 'causal_events' ? [{ execution_event_id: 'ev1' }] : [],
              }),
          }),
        }
        return thenable
      },
    }),
  }),
}

vi.mock('@/lib/clearing/drift-detection', () => ({ getSubjectDrift: () => Promise.resolve('aligned') }))
vi.mock('@/lib/reliance/engine', () => ({
  getRelianceForSubject: () =>
    Promise.resolve({ reliance_level: 'verify', conflict_recent: false }),
}))
vi.mock('@/lib/clearing/causal-hash', () => ({ getCausalChainHash: () => Promise.resolve('ch1') }))
vi.mock('@/lib/policy/outcome-policy', () => ({
  determineOutcomePolicy: () => 'ignore',
  computePolicyHash: () => 'ph1',
}))

describe('replay-determinism', () => {
  it('recomputeSubjectState returns deterministic shape', async () => {
    const subjectHash = 'sha256:abc'
    const a = await recomputeSubjectState(mockSupabase as any, subjectHash)
    const b = await recomputeSubjectState(mockSupabase as any, subjectHash)
    expect(a.subject_hash).toBe(subjectHash)
    expect(b.subject_hash).toBe(subjectHash)
    expect(a).toHaveProperty('drift_status')
    expect(a).toHaveProperty('reliance_level')
    expect(a).toHaveProperty('policy')
    expect(a).toHaveProperty('causal_hash')
    expect(a).toHaveProperty('policy_hash')
    expect(a.drift_status).toBe(b.drift_status)
    expect(a.reliance_level).toBe(b.reliance_level)
    expect(a.policy).toBe(b.policy)
    expect(a.causal_hash).toBe(b.causal_hash)
    expect(a.policy_hash).toBe(b.policy_hash)
  })
})
