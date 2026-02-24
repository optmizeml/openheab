/**
 * Contract: GET /api/browser/health
 * Unauthenticated → 401. Authenticated, no session → 200 with paired: false, null timestamps.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
}))
vi.mock('@/lib/executeos/identity/vault', () => ({
  getDefaultIdentity: vi.fn(),
}))

describe('GET /api/browser/health contract', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns 401 when unauthenticated', async () => {
    const { createClient } = await import('@/lib/supabase/server')
    vi.mocked(createClient).mockResolvedValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }),
      },
    } as any)

    const mod = await import('@/app/api/browser/health/route')
    const res = await mod.GET()
    expect(res.status).toBe(401)
    const body = await res.json()
    expect(body.error).toBe('Unauthorized')
  })

  it('returns 200 with paired: false and null timestamps when authenticated but no identity/session', async () => {
    const { createClient } = await import('@/lib/supabase/server')
    const { getDefaultIdentity } = await import('@/lib/executeos/identity/vault')
    vi.mocked(createClient).mockResolvedValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: 'user-1' } },
          error: null,
        }),
      },
    } as any)
    vi.mocked(getDefaultIdentity).mockResolvedValue(null)

    const mod = await import('@/app/api/browser/health/route')
    const res = await mod.GET()
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.paired).toBe(false)
    expect(body.lastIntrospectionAt).toBeNull()
    expect(body.lastProofAt).toBeNull()
  })

  it('returns 200 with paired: false when getDefaultIdentity throws', async () => {
    const { createClient } = await import('@/lib/supabase/server')
    const { getDefaultIdentity } = await import('@/lib/executeos/identity/vault')
    vi.mocked(createClient).mockResolvedValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: 'user-1' } },
          error: null,
        }),
      },
    } as any)
    vi.mocked(getDefaultIdentity).mockRejectedValue(new Error('DB error'))

    const mod = await import('@/app/api/browser/health/route')
    const res = await mod.GET()
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.paired).toBe(false)
    expect(body.lastIntrospectionAt).toBeNull()
    expect(body.lastProofAt).toBeNull()
  })
})
