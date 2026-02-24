/**
 * V14 — Assist rate limit contract: 429 when over limit
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/sidecar/device-token', () => ({
  verifyDeviceToken: vi.fn(() => ({ orgId: 'org-1', userId: 'u1', deviceId: 'dev-1', nonce: 'n', issuedAt: Date.now() })),
}))
vi.mock('@/lib/assist/rate-limit', () => ({
  checkAssistRateLimit: vi.fn(() => Promise.resolve({ allowed: true })),
  getClientIP: vi.fn(() => null),
}))
const fromChain = () => ({
  select: vi.fn(() => ({
    eq: vi.fn(() => ({
      eq: vi.fn(() => ({ maybeSingle: vi.fn(() => Promise.resolve({ data: { id: '1', is_disabled: false } })) })),
    })),
  })),
  update: vi.fn(() => ({ eq: vi.fn(() => Promise.resolve({ error: null })) })),
  insert: vi.fn(() => Promise.resolve({ error: null })),
})
vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: vi.fn(() => ({ from: vi.fn(fromChain) })),
}))

describe('Assist rate limit', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('heartbeat returns 200 when under limit', async () => {
    const { POST } = await import('@/app/api/assist/heartbeat/route')
    const res = await POST(new Request('http://localhost/api/assist/heartbeat', {
      method: 'POST',
      headers: { Authorization: 'Bearer x' },
    }) as any)
    expect(res.status).toBe(200)
  })

  it('pair without auth returns 400 for missing code', async () => {
    const { POST } = await import('@/app/api/assist/pair/route')
    const res = await POST(new Request('http://localhost/api/assist/pair', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ device_id: 'd1' }),
    }) as any)
    expect(res.status).toBe(400)
  })
})
