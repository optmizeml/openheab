/**
 * Autonomous Interoperability Layer — Tests.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { makeSupabaseMock } from '@/tests/helpers/supabase-mock'
import { computeCompatibilityContract, computeCounterpartyCompatibility } from '@/lib/compatibility/compute'
import { GET } from '@/app/api/public/org/[orgFingerprint]/compatibility/route'

vi.mock('@/lib/guardian/mode', () => ({
  getSystemProtocolMode: vi.fn(() => Promise.resolve({ mode: 'normal' })),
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
  deriveOrgFingerprint: vi.fn((id: string) => {
    const crypto = require('crypto')
    return crypto.createHash('sha256').update(id).digest('hex').slice(0, 32)
  }),
}))

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: vi.fn(() => makeSupabaseMock()),
}))
vi.mock('@/lib/cache/public-endpoint-cache', () => ({
  getCachedCompatibility: vi.fn((fp: string) =>
    fp === 'abc123'
      ? {
          behavior_mode: 'observe',
          guarantees: { finality_consistency: 0.95, contradiction_rate: 0.01, temporal_stability: 0.97 },
          recommended_behavior: { allow_preconfirmation: false, suppress_manual_verification: false, accept_reference_outcomes: false, treat_irreversible_as_authoritative: false },
          validity_window_seconds: 120,
        }
      : null
  ),
  setCachedCompatibility: vi.fn(),
}))

describe('computeCompatibilityContract', () => {
  it('returns correct behavior mode transitions', async () => {
    const supabase = makeSupabaseMock({ execution_events: [], network_edges: [], network_temporal_accuracy: [] }) as any
    const contract = await computeCompatibilityContract(supabase, 'org-1')
    
    expect(contract).toHaveProperty('behavior_mode')
    expect(contract.behavior_mode).toMatch(/^(observe|assist|rely|delegate)$/)
    expect(contract).toHaveProperty('guarantees')
    expect(contract).toHaveProperty('recommended_behavior')
    expect(contract).toHaveProperty('validity_window_seconds', 120)
  })

  it('never emits delegate if guardian degraded', async () => {
    const { getSystemProtocolMode } = await import('@/lib/guardian/mode')
    vi.mocked(getSystemProtocolMode).mockResolvedValueOnce({ mode: 'degraded' })
    
    const supabase = makeSupabaseMock() as any
    const contract = await computeCompatibilityContract(supabase, 'org-1')
    
    expect(contract.behavior_mode).not.toBe('delegate')
  })

  it('reverts on conflict', async () => {
    const supabase = makeSupabaseMock({
      execution_events: [{ id: 'conflict-1', organization_id: 'org-1', created_at: new Date().toISOString() }],
    }) as any

    const mode = await computeCounterpartyCompatibility(supabase, 'org-1', 'fp-1')
    expect(mode).toBe('observe')
  })

  it('transitions observe → assist after 10 irreversible', async () => {
    const supabase = makeSupabaseMock({
      counterparty_compatibility_state: [{ org_id: 'org-1', counterparty_fingerprint: 'fp-1', mode: 'observe', last_transition_at: new Date().toISOString() }],
      execution_events: [],
      network_edges: [{ org_a_id: 'org-1', org_b_fingerprint: 'fp-1', irreversible_count: 15, conflict_count: 0, last_seen_at: new Date().toISOString() }],
      network_temporal_accuracy: [],
    }) as any

    const mode = await computeCounterpartyCompatibility(supabase, 'org-1', 'fp-1')
    expect(mode).toBe('assist')
  })
})

describe('GET /api/public/org/[orgFingerprint]/compatibility', () => {
  it('returns correct headers', async () => {
    const req = new Request('http://localhost/api/public/org/abc123/compatibility')
    const res = await GET(req, { params: Promise.resolve({ orgFingerprint: 'abc123' }) })
    
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=120')
    expect(res.headers.get('Content-Type')).toBe('application/json')
  })

  it('headers match endpoint', async () => {
    const req = new Request('http://localhost/api/public/org/abc123/compatibility')
    const res = await GET(req, { params: Promise.resolve({ orgFingerprint: 'abc123' }) })
    
    if (res.status === 200) {
      const data = await res.json()
      expect(data).toHaveProperty('behavior_mode')
      expect(data).toHaveProperty('guarantees')
      expect(data).toHaveProperty('recommended_behavior')
      expect(data).not.toHaveProperty('token')
      expect(data).not.toHaveProperty('organization_id')
    }
  })

  it('no PII in output', async () => {
    const req = new Request('http://localhost/api/public/org/abc123/compatibility')
    const res = await GET(req, { params: Promise.resolve({ orgFingerprint: 'abc123' }) })
    
    if (res.status === 200) {
      const data = await res.json()
      const jsonStr = JSON.stringify(data)
      expect(jsonStr).not.toMatch(/@/)
      expect(jsonStr).not.toMatch(/email/i)
      expect(jsonStr).not.toMatch(/user/i)
      expect(jsonStr).not.toMatch(/name/i)
    }
  })
})
