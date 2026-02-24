/**
 * Delegation intake API rate limit tests.
 * Rate limit triggers 429 after threshold.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: vi.fn(),
}))

vi.mock('@/lib/supabase/server', () => {
  const chain = (result: unknown) => ({
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn(() =>
            Promise.resolve({ data: { id: 'link-1' }, error: null })
          ),
        })),
      })),
      insert: vi.fn(() =>
        Promise.resolve({ data: null, error: null })
      ),
    })),
  })
  return { createClient: vi.fn(() => chain(null)) }
})

describe('POST /api/delegation/intake rate limit', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns 429 when rate limit exceeded', async () => {
    const { checkRateLimit } = await import('@/lib/rate-limit')
    vi.mocked(checkRateLimit).mockResolvedValue({ allowed: false, retryAfter: 3600 })

    const mod = await import('@/app/api/delegation/intake/route')
    const req = new NextRequest('http://localhost/api/delegation/intake', {
      method: 'POST',
      body: JSON.stringify({
        slug: 'abc',
        responsibility_text: 'Do something',
      }),
      headers: { 'Content-Type': 'application/json' },
    })

    const res = await mod.POST(req)
    expect(res.status).toBe(429)
    const body = await res.json()
    expect(body.error).toContain('Too many requests')
    expect(body.retryAfter).toBe(3600)
    expect(res.headers.get('Retry-After')).toBe('3600')
  })

  it('allows request when under limit', async () => {
    const { checkRateLimit } = await import('@/lib/rate-limit')
    vi.mocked(checkRateLimit).mockResolvedValue({ allowed: true })

    const mod = await import('@/app/api/delegation/intake/route')
    const req = new NextRequest('http://localhost/api/delegation/intake', {
      method: 'POST',
      body: JSON.stringify({
        slug: 'abc',
        responsibility_text: 'Do something',
      }),
      headers: { 'Content-Type': 'application/json' },
    })

    const res = await mod.POST(req)
    expect(res.status).not.toBe(429)
  })
})
