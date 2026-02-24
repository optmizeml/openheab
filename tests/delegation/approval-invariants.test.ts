/**
 * Delegation v2 approval invariants.
 * - Non-owner approve returns 403
 * - Owner approve creates run; second approve returns same runId (idempotent)
 * - Declined cannot be approved (409)
 * - Approved cannot be declined (409)
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn().mockResolvedValue({ allowed: true }) }))
vi.mock('@/lib/api-utils/auth', () => ({ requireAuth: vi.fn() }))
vi.mock('@/lib/executeos/engine', () => ({ createGoalFromIntent: vi.fn() }))
vi.mock('@/lib/executeos/intent-envelope', () => ({ createIntentEnvelope: vi.fn((x: { userText: string }) => ({ userText: x.userText })) }))

function createSupabaseChain() {
  const chain: any = {
    from: vi.fn(() => chain),
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    single: vi.fn(),
    update: vi.fn(() => ({ eq: vi.fn(() => Promise.resolve({ error: null })) })),
  }
  return chain
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
}))

describe('Delegation approval invariants', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    const { checkRateLimit } = await import('@/lib/rate-limit')
    vi.mocked(checkRateLimit).mockResolvedValue({ allowed: true })
  })

  it('non-owner approve returns 403', async () => {
    const { createClient } = await import('@/lib/supabase/server')
    const chain = createSupabaseChain()
    vi.mocked(createClient).mockReturnValue(chain as any)

    chain.single
      .mockResolvedValueOnce({
        data: { id: 'i1', link_id: 'l1', responsibility_text: 'Do X', status: 'pending', goal_id: null, run_id: null },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { user_id: 'other-user' },
        error: null,
      })

    const { requireAuth } = await import('@/lib/api-utils/auth')
    vi.mocked(requireAuth).mockResolvedValue({ userId: 'current-user' } as any)

    const mod = await import('@/app/api/delegation/intakes/[id]/approve/route')
    const req = new NextRequest('http://localhost/api/delegation/intakes/i1/approve', { method: 'POST' })
    const res = await mod.POST(req, { params: { id: 'i1' } })
    expect(res.status).toBe(403)
  })

  it('owner approve creates run; second approve returns same runId (idempotent)', async () => {
    const { createClient } = await import('@/lib/supabase/server')
    const chain = createSupabaseChain()
    vi.mocked(createClient).mockReturnValue(chain as any)

    const { requireAuth } = await import('@/lib/api-utils/auth')
    const { createGoalFromIntent } = await import('@/lib/executeos/engine')
    vi.mocked(requireAuth).mockResolvedValue({ userId: 'owner' } as any)
    vi.mocked(createGoalFromIntent).mockResolvedValue({ goalId: 'g1', runId: 'r1' } as any)

    chain.single
      .mockResolvedValueOnce({
        data: { id: 'i1', link_id: 'l1', responsibility_text: 'Do X', status: 'pending', goal_id: null, run_id: null },
        error: null,
      })
      .mockResolvedValueOnce({ data: { user_id: 'owner' }, error: null })

    const mod = await import('@/app/api/delegation/intakes/[id]/approve/route')
    const req = new NextRequest('http://localhost/api/delegation/intakes/i1/approve', { method: 'POST' })

    const res1 = await mod.POST(req, { params: { id: 'i1' } })
    expect(res1.status).toBe(200)
    const body1 = await res1.json()
    expect(body1.goalId).toBe('g1')
    expect(body1.runId).toBe('r1')

    chain.single.mockReset()
    chain.single
      .mockResolvedValueOnce({
        data: { id: 'i1', link_id: 'l1', responsibility_text: 'Do X', status: 'approved', goal_id: 'g1', run_id: 'r1' },
        error: null,
      })
      .mockResolvedValueOnce({ data: { user_id: 'owner' }, error: null })

    const res2 = await mod.POST(req, { params: { id: 'i1' } })
    expect(res2.status).toBe(200)
    const body2 = await res2.json()
    expect(body2.goalId).toBe('g1')
    expect(body2.runId).toBe('r1')
  })

  it('declined cannot be approved (returns 409)', async () => {
    const { createClient } = await import('@/lib/supabase/server')
    const chain = createSupabaseChain()
    vi.mocked(createClient).mockReturnValue(chain as any)

    chain.single
      .mockResolvedValueOnce({
        data: { id: 'i1', link_id: 'l1', responsibility_text: 'Do X', status: 'declined', goal_id: null, run_id: null },
        error: null,
      })
      .mockResolvedValueOnce({ data: { user_id: 'owner' }, error: null })

    const { requireAuth } = await import('@/lib/api-utils/auth')
    vi.mocked(requireAuth).mockResolvedValue({ userId: 'owner' } as any)

    const mod = await import('@/app/api/delegation/intakes/[id]/approve/route')
    const req = new NextRequest('http://localhost/api/delegation/intakes/i1/approve', { method: 'POST' })
    const res = await mod.POST(req, { params: { id: 'i1' } })
    expect(res.status).toBe(409)
  })

  it('approved cannot be declined (returns 409)', async () => {
    const { createClient } = await import('@/lib/supabase/server')
    const chain = createSupabaseChain()
    vi.mocked(createClient).mockReturnValue(chain as any)

    chain.single
      .mockResolvedValueOnce({
        data: { id: 'i1', link_id: 'l1', status: 'approved' },
        error: null,
      })
      .mockResolvedValueOnce({ data: { user_id: 'owner' }, error: null })

    const { requireAuth } = await import('@/lib/api-utils/auth')
    vi.mocked(requireAuth).mockResolvedValue({ userId: 'owner' } as any)

    const mod = await import('@/app/api/delegation/intakes/[id]/decline/route')
    const req = new NextRequest('http://localhost/api/delegation/intakes/i1/decline', { method: 'POST' })
    const res = await mod.POST(req, { params: { id: 'i1' } })
    expect(res.status).toBe(409)
  })
})
