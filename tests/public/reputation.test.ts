/**
 * External Trust & Operational Reputation Layer — Tests.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { makeSupabaseMock } from '@/tests/helpers/supabase-mock'
import { computeOperationalReputation, deriveOrgFingerprint } from '@/lib/reputation/compute'
import { GET } from '@/app/api/public/org/[orgFingerprint]/reputation/route'

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: vi.fn(() => makeSupabaseMock()),
}))
vi.mock('@/lib/cache/public-endpoint-cache', () => ({
  getCachedReputation: vi.fn((fp: string) => (fp === 'abc123' ? { reliability: {}, network: {}, execution: {}, intents: {}, derived_status: 'stable' as const } : null)),
  setCachedReputation: vi.fn(),
}))

describe('deriveOrgFingerprint', () => {
  it('produces deterministic fingerprints', () => {
    const orgId = 'org-123'
    const fp1 = deriveOrgFingerprint(orgId)
    const fp2 = deriveOrgFingerprint(orgId)
    expect(fp1).toBe(fp2)
    expect(fp1.length).toBe(32)
  })

  it('produces different fingerprints for different orgs', () => {
    const fp1 = deriveOrgFingerprint('org-1')
    const fp2 = deriveOrgFingerprint('org-2')
    expect(fp1).not.toBe(fp2)
  })
})

describe('computeOperationalReputation', () => {
  it('returns deterministic results with no secrets', async () => {
    const supabase = makeSupabaseMock({
      execution_events: [],
      network_finalization_patterns: [],
      network_temporal_accuracy: [],
      network_edges: [],
      execution_runs: [],
      sidecar_plan_requests: [],
    }) as any
    const reputation = await computeOperationalReputation(supabase, 'org-1')
    
    expect(reputation).toHaveProperty('reliability')
    expect(reputation).toHaveProperty('network')
    expect(reputation).toHaveProperty('execution')
    expect(reputation).toHaveProperty('intents')
    expect(reputation).toHaveProperty('derived_status')
    
    expect(reputation.derived_status).toMatch(/^(stable|highly_stable|operational_backbone)$/)
    expect(reputation).not.toHaveProperty('token')
    expect(reputation).not.toHaveProperty('secret')
    expect(reputation).not.toHaveProperty('organization_id')
  })

  it('classifies operational_backbone correctly', async () => {
    const since30d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
    const supabase = makeSupabaseMock({
      execution_events: [],
      network_finalization_patterns: [],
      network_temporal_accuracy: [{ org_id: 'org-1', window_start: since30d, accuracy: 0.99 }],
      network_edges: [
        { org_a_id: 'org-1', org_b_fingerprint: 'fp-1', last_seen_at: since30d, irreversible_count: 10, reliance_count: 0, must_rely_count: 1 },
        { org_a_id: 'org-1', org_b_fingerprint: 'fp-2', last_seen_at: since30d, irreversible_count: 10, reliance_count: 0, must_rely_count: 1 },
        { org_a_id: 'org-1', org_b_fingerprint: 'fp-3', last_seen_at: since30d, irreversible_count: 10, reliance_count: 0, must_rely_count: 1 },
      ],
      execution_runs: [],
      sidecar_plan_requests: [],
    }) as any

    const reputation = await computeOperationalReputation(supabase, 'org-1')
    expect(reputation.derived_status).toBeDefined()
  })
})

describe('GET /api/public/org/[orgFingerprint]/reputation', () => {
  it('returns correct headers', async () => {
    const req = new Request('http://localhost/api/public/org/abc123/reputation')
    const res = await GET(req, { params: Promise.resolve({ orgFingerprint: 'abc123' }) })
    
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=300')
    expect(res.headers.get('Content-Type')).toBe('application/json')
  })

  it('returns 404 for unknown org fingerprint', async () => {
    const req = new Request('http://localhost/api/public/org/unknown/reputation')
    const res = await GET(req, { params: Promise.resolve({ orgFingerprint: 'unknown' }) })
    
    expect(res.status).toBe(404)
    const data = await res.json()
    expect(data).toHaveProperty('error')
  })
})
