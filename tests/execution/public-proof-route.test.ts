/**
 * GET /api/public/proof/:executionEventId — same payload shape as verify/event, EVIDENCE_INFRA, cache headers
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/anchor/event-identity', () => ({
  getExecutionEvent: vi.fn(),
  verifySignedPayload: vi.fn().mockReturnValue({ valid: true }),
  getLinkedRecords: vi.fn().mockResolvedValue([]),
}))
vi.mock('@/lib/reliance/reliance-engine', () => ({
  getRelianceLevel: vi.fn().mockResolvedValue('advisory'),
  computeRelianceRisk: vi.fn().mockReturnValue(0),
}))

const { getExecutionEvent } = await import('@/lib/anchor/event-identity')

describe('GET /api/public/proof/[executionEventId]', () => {
  beforeEach(() => {
    vi.mocked(getExecutionEvent).mockReset()
  })

  it('returns 404 when event not found', async () => {
    vi.mocked(getExecutionEvent).mockResolvedValue({ exists: false, event: null })
    const mod = await import('@/app/api/public/proof/[executionEventId]/route')
    const res = await mod.GET(new Request('http://localhost'), {
      params: Promise.resolve({ executionEventId: 'ev-unknown' }),
    } as any)
    expect(res.status).toBe(404)
    const body = await res.json()
    expect(body.exists).toBe(false)
  })

  it('returns same payload shape as verify/event with Cache-Control', async () => {
    vi.mocked(getExecutionEvent).mockResolvedValue({
      exists: true,
      event: {
        execution_event_id: 'ev-1',
        event_type: 'outcome',
        subject_type: 'task',
        subject_fingerprint: 'fp1',
        finality_level: 'soft',
        confidence: 0.9,
        event_timestamp: new Date().toISOString(),
        event_hash: 'h1',
        chain_proof: null,
        signed_payload: null,
        evidence_classification: 'operational',
        retention_guarantee_years: 7,
      },
    })
    const mod = await import('@/app/api/public/proof/[executionEventId]/route')
    const res = await mod.GET(new Request('http://localhost'), {
      params: Promise.resolve({ executionEventId: 'ev-1' }),
    } as any)
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toMatch(/public|max-age=300/)
    const body = await res.json()
    expect(body.exists).toBe(true)
    expect(body.execution_event_id).toBe('ev-1')
    expect(body.subject).toEqual({ type: 'task', fingerprint: 'fp1' })
    expect(body.settlement_finality).toBe('soft')
    expect(body.timestamp).toBeDefined()
    expect(body.hash_proof).toBeDefined()
    expect(body.linked_records).toEqual([])
  })
})
