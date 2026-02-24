/**
 * Contract: GET/POST /api/browser/introspect shape and auth.
 * Mocked session/identity responses.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/api-utils/auth', () => ({
  requireAuth: vi.fn(),
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
}))
vi.mock('@/lib/executeos/identity/vault', () => ({
  getDefaultIdentity: vi.fn(),
}))

describe('Browser introspect API contract', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('GET returns paired: false when no identity', async () => {
    const { requireAuth } = await import('@/lib/api-utils/auth')
    const { getDefaultIdentity } = await import('@/lib/executeos/identity/vault')
    vi.mocked(requireAuth).mockResolvedValue({ userId: 'u1' } as any)
    vi.mocked(getDefaultIdentity).mockResolvedValue(null)

    const mod = await import('@/app/api/browser/introspect/route')
    const req = new Request('http://localhost/api/browser/introspect', { method: 'GET' })
    const res = await mod.GET(req as any)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.paired).toBe(false)
    expect(body.needsYou).toBe('pair_browser')
    expect(body.introspection).toBeNull()
  })

  it('GET returns paired: true and introspection when session has metadata.introspection', async () => {
    const { requireAuth } = await import('@/lib/api-utils/auth')
    const { getDefaultIdentity } = await import('@/lib/executeos/identity/vault')
    const { createClient } = await import('@/lib/supabase/server')
    vi.mocked(requireAuth).mockResolvedValue({ userId: 'u1' } as any)
    vi.mocked(getDefaultIdentity).mockResolvedValue({ id: 'id1' } as any)
    const mockIntro = { url: 'https://example.com', title: 'Example' }
    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn(() => ({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({
          data: { id: 's1', metadata: { introspection: mockIntro } },
          error: null,
        }),
      })),
    } as any)

    const mod = await import('@/app/api/browser/introspect/route')
    const req = new Request('http://localhost/api/browser/introspect', { method: 'GET' })
    const res = await mod.GET(req as any)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.paired).toBe(true)
    expect(body.introspection).toEqual(mockIntro)
    expect(body.needsYou).toBeNull()
  })

  it('POST returns 400 when body has no valid introspection url', async () => {
    const { requireAuth } = await import('@/lib/api-utils/auth')
    vi.mocked(requireAuth).mockResolvedValue({ userId: 'u1' } as any)

    const mod = await import('@/app/api/browser/introspect/route')
    const req = new Request('http://localhost/api/browser/introspect', {
      method: 'POST',
      body: JSON.stringify({}),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await mod.POST(req as any)
    expect(res.status).toBe(400)
  })
})
