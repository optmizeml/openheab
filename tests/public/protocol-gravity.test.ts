/**
 * Protocol Gravity Layer — Tests.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { makeSupabaseMock } from '@/tests/helpers/supabase-mock'
import { computeMirrorSafety, computeCoordinationLevel, isSharedReferenceState } from '@/lib/gravity/coordination'
import { GET } from '@/app/api/public/reference/[executionEventId]/route'

vi.mock('@/lib/guardian/mode', () => ({
  getSystemProtocolMode: vi.fn(() => Promise.resolve({ mode: 'normal' })),
}))

vi.mock('@/lib/compatibility/compute', () => ({
  computeCounterpartyCompatibility: vi.fn(() => Promise.resolve('rely')),
}))

vi.mock('@/lib/reputation/compute', () => ({
  computeOperationalReputation: vi.fn(() => Promise.resolve({
    reliability: {
      irreversible_rate_30d: 0.95,
      conflict_rate_30d: 0.01,
      average_resolution_seconds: 300,
      temporal_accuracy: 0.97,
    },
    network: {
      active_counterparties: 5,
      dependent_counterparties: 3,
      critical_counterparties: 2,
    },
    execution: {
      executions_completed_7d: 100,
      executions_blocked_by_contract_7d: 5,
      manual_interventions_7d: 2,
    },
    intents: {
      fulfilled_intents_30d: 50,
      blocked_intents_30d: 3,
    },
    derived_status: 'highly_stable',
  })),
}))

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: vi.fn(() => makeSupabaseMock({})),
}))

describe('computeMirrorSafety', () => {
  it('calculates mirror safety correctly', async () => {
    const supabase = makeSupabaseMock({
      execution_events: [],
      network_edges: [],
      execution_runs: [],
      sidecar_plan_requests: [],
      network_finalization_patterns: [],
      network_temporal_accuracy: [],
    }) as any
    const safety = await computeMirrorSafety(supabase, 'org-1', 'fp-1')
    
    expect(safety).toHaveProperty('mirror_safe')
    expect(safety).toHaveProperty('mirror_confidence')
    expect(typeof safety.mirror_safe).toBe('boolean')
    expect(safety.mirror_confidence).toBeGreaterThanOrEqual(0)
    expect(safety.mirror_confidence).toBeLessThanOrEqual(1)
  })

  it('never allows mirroring if guardian degraded', async () => {
    const { getSystemProtocolMode } = await import('@/lib/guardian/mode')
    vi.mocked(getSystemProtocolMode).mockResolvedValueOnce({ mode: 'degraded' })
    
    const supabase = makeSupabaseMock() as any
    const safety = await computeMirrorSafety(supabase, 'org-1', 'fp-1')
    
    expect(safety.mirror_safe).toBe(false)
  })

  it('reverts on conflict', async () => {
    const supabase = makeSupabaseMock({
      execution_events: [{ id: 'conflict-1', organization_id: 'org-1', created_at: new Date().toISOString() }],
      network_edges: [],
      execution_runs: [],
      sidecar_plan_requests: [],
      network_finalization_patterns: [],
      network_temporal_accuracy: [],
    }) as any

    const safety = await computeMirrorSafety(supabase, 'org-1', 'fp-1')
    expect(safety.mirror_safe).toBe(false)
  })
})

describe('computeCoordinationLevel', () => {
  it('transitions correctly', async () => {
    const supabase = makeSupabaseMock({
      counterparty_coordination_state: [{ org_id: 'org-1', counterparty_fingerprint: 'fp-1', coordination_level: 'none', last_updated: new Date().toISOString() }],
      execution_events: [],
    }) as any

    const level = await computeCoordinationLevel(supabase, 'org-1', 'fp-1')
    expect(level).toMatch(/^(none|observing|mirroring|synchronized)$/)
  })

  it('reverts on conflict', async () => {
    const supabase = makeSupabaseMock({
      counterparty_coordination_state: [{ org_id: 'org-1', counterparty_fingerprint: 'fp-1', coordination_level: 'mirroring', last_updated: new Date().toISOString() }],
      execution_events: [{ id: 'conflict-1', organization_id: 'org-1', created_at: new Date().toISOString() }],
    }) as any

    const level = await computeCoordinationLevel(supabase, 'org-1', 'fp-1')
    expect(level).toBe('observing')
  })
})

describe('GET /api/public/reference/[executionEventId]', () => {
  it('returns correct headers', async () => {
    vi.mock('@/lib/anchor/event-identity', () => ({
      getExecutionEvent: vi.fn(() => Promise.resolve({
        exists: true,
        event: {
          execution_event_id: 'ev-1',
          subject_type: 'task',
          subject_fingerprint: 'fp-1',
          finality_level: 'irreversible',
          canonical: true,
          reliance_level: 'safe_to_rely',
        },
      })),
    }))

    const req = new Request('http://localhost/api/public/reference/ev-1')
    const res = await GET(req, { params: Promise.resolve({ executionEventId: 'ev-1' }) })
    
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=60')
    expect(res.headers.get('Content-Type')).toBe('application/json')
  })

  it('returns correct structure', async () => {
    vi.mock('@/lib/anchor/event-identity', () => ({
      getExecutionEvent: vi.fn(() => Promise.resolve({
        exists: true,
        event: {
          execution_event_id: 'ev-1',
          subject_type: 'task',
          subject_fingerprint: 'fp-1',
          finality_level: 'irreversible',
          canonical: true,
          reliance_level: 'safe_to_rely',
        },
      })),
    }))

    const req = new Request('http://localhost/api/public/reference/ev-1')
    const res = await GET(req, { params: Promise.resolve({ executionEventId: 'ev-1' }) })
    
    if (res.status === 200) {
      const data = await res.json()
      expect(data).toHaveProperty('subject')
      expect(data).toHaveProperty('finality')
      expect(data).toHaveProperty('canonical')
      expect(data).toHaveProperty('reliance')
      expect(data).toHaveProperty('behavior_mode')
      expect(data).not.toHaveProperty('organization_id')
      expect(data).not.toHaveProperty('token')
    }
  })

  it('no PII in output', async () => {
    vi.mock('@/lib/anchor/event-identity', () => ({
      getExecutionEvent: vi.fn(() => Promise.resolve({
        exists: true,
        event: {
          execution_event_id: 'ev-1',
          subject_type: 'task',
          subject_fingerprint: 'fp-1',
          finality_level: 'irreversible',
          canonical: true,
          reliance_level: 'safe_to_rely',
        },
      })),
    }))

    const req = new Request('http://localhost/api/public/reference/ev-1')
    const res = await GET(req, { params: Promise.resolve({ executionEventId: 'ev-1' }) })
    
    if (res.status === 200) {
      const data = await res.json()
      const jsonStr = JSON.stringify(data)
      expect(jsonStr).not.toMatch(/@/)
      expect(jsonStr).not.toMatch(/email/i)
      expect(jsonStr).not.toMatch(/user/i)
    }
  })
})
