/**
 * V14 — Assist endpoints: no forbidden keys in responses
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockVerify = vi.fn()
const mockService = {
  from: vi.fn(() => ({
    select: vi.fn(() => ({
      eq: vi.fn(() => ({
        eq: vi.fn(() =>
          Promise.resolve({
            data: { platform: 'mac', last_seen_at: null, is_disabled: false, allow_actions: false },
          })
        ),
        maybeSingle: vi.fn(() =>
          Promise.resolve({
            data: { platform: 'mac', last_seen_at: null, is_disabled: false, allow_actions: false },
          })
        ),
      })),
    })),
    insert: vi.fn(() => Promise.resolve({ error: null })),
    update: vi.fn(() => ({ eq: vi.fn(() => Promise.resolve({ error: null })) })),
  })),
}

vi.mock('@/lib/sidecar/device-token', () => ({
  verifyDeviceToken: (...args: unknown[]) => mockVerify(...args),
  signDeviceToken: vi.fn(() => 'mock-token'),
}))
vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: () => mockService,
}))

const FORBIDDEN = ['org_id', 'organization_id', 'plan', 'steps', 'payload', 'subject_fingerprint', 'subject_hash']

describe('Assist endpoints no-leak', () => {
  beforeEach(() => {
    mockVerify.mockReturnValue({
      orgId: 'org-1',
      userId: 'user-1',
      deviceId: 'dev-1',
      nonce: 'n',
      issuedAt: Date.now(),
    })
  })

  it('GET /api/assist/status response has no forbidden keys', async () => {
    const { GET } = await import('@/app/api/assist/status/route')
    const res = await GET(new Request('http://localhost/api/assist/status', {
      headers: { Authorization: 'Bearer x' },
    }) as any)
    const data = await res.json()
    const str = JSON.stringify(data)
    for (const key of FORBIDDEN) {
      expect(str).not.toContain(key)
    }
  })

  it('POST /api/assist/heartbeat response has no forbidden keys', async () => {
    const { POST } = await import('@/app/api/assist/heartbeat/route')
    const res = await POST(new Request('http://localhost/api/assist/heartbeat', {
      method: 'POST',
      headers: { Authorization: 'Bearer x' },
    }) as any)
    const data = await res.json()
    const str = JSON.stringify(data)
    for (const key of FORBIDDEN) {
      expect(str).not.toContain(key)
    }
  })
})
