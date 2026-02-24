/**
 * Needs-you + Resume acceptance (Phase 1)
 * - Resume API is idempotent with Idempotency-Key
 * - Correct error format when run not found or not resumable
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const requireAuthMock = vi.fn()
vi.mock('@/lib/api-utils/auth', () => ({
  requireAuth: (...args: any[]) => requireAuthMock(...args),
}))

const mockFrom = vi.fn()
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() => ({
    from: mockFrom,
  })),
}))

vi.mock('@/lib/executeos/engine', () => ({
  emitEvent: vi.fn(() => Promise.resolve()),
}))

let rateLimitCallCount = 0
vi.mock('@/lib/api-utils/rate-limit', () => ({
  checkRateLimit: vi.fn(() => {
    rateLimitCallCount++
    if (rateLimitCallCount >= 2) {
      return { allowed: false, remaining: 0, resetAt: Date.now() + 60000 }
    }
    return { allowed: true, remaining: 29, resetAt: Date.now() + 60000 }
  }),
}))

describe('Needs-you and Resume', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    rateLimitCallCount = 0
    requireAuthMock.mockResolvedValue({ userId: 'user-1' })
  })

  it('resume API requires runId or threadId', async () => {
    const { POST } = await import('@/app/api/execution/resume/route')
    const req = new NextRequest('http://localhost/api/execution/resume', {
      method: 'POST',
      body: JSON.stringify({}),
    })
    const res = await POST(req)
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toContain('runId')
  })

  it('resume API returns 429 and correct format when rate limit exceeded', async () => {
    rateLimitCallCount = 0
    const run = { id: 'run-1', goal_id: 'goal-1', status: 'paused' }
    const goal = { user_id: 'user-1' }
    mockFrom.mockImplementation((table: string) => {
      const c: any = {
        select: vi.fn().mockReturnThis(),
        update: vi.fn().mockReturnThis(),
        insert: vi.fn().mockResolvedValue({}),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        single: vi.fn().mockResolvedValue({ data: null, error: null }),
      }
      if (table === 'idempotency_keys') c.maybeSingle.mockResolvedValue({ data: null, error: null })
      if (table === 'execution_runs') c.maybeSingle.mockResolvedValue({ data: run, error: null })
      if (table === 'goals') c.single.mockResolvedValue({ data: goal, error: null })
      if (table === 'browser_tasks') c.maybeSingle.mockResolvedValue({ data: null, error: null })
      return c
    })
    const { POST } = await import('@/app/api/execution/resume/route')
    const res = await POST(new NextRequest('http://localhost/api/execution/resume', { method: 'POST', body: JSON.stringify({ runId: 'run-1' }) }))
    expect(res.status).toBe(200)
    const res2 = await POST(new NextRequest('http://localhost/api/execution/resume', { method: 'POST', body: JSON.stringify({ runId: 'run-1' }) }))
    expect(res2.status).toBe(429)
    const body = await res2.json()
    expect(body.error).toBeDefined()
    expect(body.requestId).toBeDefined()
  })

  it('resume API returns friendly error when run not found', async () => {
    const chain = (maybeSingleData: any) => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: maybeSingleData, error: null }),
    })
    mockFrom.mockImplementation((table: string) => {
      if (table === 'idempotency_keys') return chain(null)
      if (table === 'execution_runs') return chain(null)
      return chain(null)
    })
    const { POST } = await import('@/app/api/execution/resume/route')
    const req = new NextRequest('http://localhost/api/execution/resume', {
      method: 'POST',
      body: JSON.stringify({ runId: 'run-123' }),
    })
    const res = await POST(req)
    expect(res.status).toBe(404)
    const body = await res.json()
    expect(body.error).toBeDefined()
  })
})
