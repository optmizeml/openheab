/**
 * Artifacts API rate limit tests.
 * Rate limit triggers 429 after threshold.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: vi.fn(),
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() => ({
    from: vi.fn(() => ({
      insert: vi.fn(() => ({
        select: vi.fn(() => ({
          single: vi.fn(() => Promise.resolve({ data: { id: 'art-1' }, error: null })),
        })),
      })),
      update: vi.fn(() => ({
        eq: vi.fn(() => Promise.resolve({ error: null })),
      })),
    })),
  })),
}))

vi.mock('@/lib/api-utils/auth', () => ({
  requireAuth: vi.fn().mockResolvedValue({ userId: 'user-1' }),
}))

vi.mock('@/lib/artifacts/public-allowlist', () => ({
  sanitizePublicArtifact: vi.fn((_t: string, x: unknown) => x),
}))

describe('POST /api/artifacts rate limit', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns 429 when rate limit exceeded', async () => {
    const { checkRateLimit } = await import('@/lib/rate-limit')
    vi.mocked(checkRateLimit).mockResolvedValue({ allowed: false, retryAfter: 3600 })

    const mod = await import('@/app/api/artifacts/route')
    const req = new NextRequest('http://localhost/api/artifacts', {
      method: 'POST',
      body: JSON.stringify({ type: 'receipt', payload: { title: 'OK' } }),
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

    const mod = await import('@/app/api/artifacts/route')
    const req = new NextRequest('http://localhost/api/artifacts', {
      method: 'POST',
      body: JSON.stringify({ type: 'receipt', payload: { title: 'OK' } }),
      headers: { 'Content-Type': 'application/json' },
    })

    const res = await mod.POST(req)
    expect(res.status).not.toBe(429)
  })
})
