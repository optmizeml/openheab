/**
 * V14.1 — Assist pair route must never echo pairing code or sensitive inputs.
 * Regression: response JSON must not contain the submitted code, and must not
 * leak device_token literal; access_token only on success.
 */

import { describe, it, expect, vi } from 'vitest'

const SAMPLE_CODE = 'ABC123XY'

vi.mock('@/lib/sidecar/device-token', () => ({
  verifyDeviceToken: vi.fn(() => null),
  signDeviceToken: vi.fn(() => 'mock-token'),
}))
vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: vi.fn(() => ({
    from: vi.fn(() => ({
      select: vi.fn(() => ({ eq: vi.fn(() => ({ maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })) })) })),
      update: vi.fn(() => ({ eq: vi.fn(() => Promise.resolve({ error: null })) })),
      insert: vi.fn(() => Promise.resolve({ error: null })),
    })),
  })),
}))
vi.mock('@/lib/assist/rate-limit', () => ({
  checkAssistRateLimit: vi.fn(() => Promise.resolve({ allowed: true })),
  getClientIP: vi.fn(() => null),
}))

describe('Assist pair no-echo', () => {
  it('400 for missing code: response must not contain submitted code or device_token literal', async () => {
    const { POST } = await import('@/app/api/assist/pair/route')
    const res = await POST(
      new Request('http://localhost/api/assist/pair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: SAMPLE_CODE }),
      }) as any
    )
    const data = await res.json()
    const str = JSON.stringify(data)
    expect(str).not.toContain(SAMPLE_CODE)
    expect(str).not.toContain('device_token')
    expect(str).not.toContain('pairing_code')
  })

  it('400 for missing device_id: response must not contain submitted code', async () => {
    const { POST } = await import('@/app/api/assist/pair/route')
    const res = await POST(
      new Request('http://localhost/api/assist/pair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: SAMPLE_CODE, device_id: '' }),
      }) as any
    )
    const data = await res.json()
    const str = JSON.stringify(data)
    expect(str).not.toContain(SAMPLE_CODE)
    expect(str).not.toContain('device_token')
  })

  it('404 for invalid code: response must not echo code', async () => {
    const { POST } = await import('@/app/api/assist/pair/route')
    const res = await POST(
      new Request('http://localhost/api/assist/pair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: SAMPLE_CODE, device_id: 'dev-1', platform: 'mac' }),
      }) as any
    )
    const data = await res.json()
    const str = JSON.stringify(data)
    expect(str).not.toContain(SAMPLE_CODE)
    expect(str).not.toContain('pairing_code')
    expect(str).not.toContain('device_token')
  })

  it('on success response may include access_token but never pairing_code or echoed code', async () => {
    const { createServiceClient } = await import('@/lib/supabase/service')
    const pairingRow = {
      code: SAMPLE_CODE,
      org_id: 'org-1',
      user_id: 'user-1',
      expires_at: new Date(Date.now() + 60000).toISOString(),
      used_at: null,
    }
    const pairingChain = {
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn(() => Promise.resolve({ data: pairingRow, error: null })),
        })),
      })),
      update: vi.fn(() => ({ eq: vi.fn(() => Promise.resolve({ error: null })) })),
    }
    const devicesChain = {
      select: vi.fn(() => ({
        eq: vi.fn(() => ({ maybeSingle: vi.fn(() => Promise.resolve({ data: null })) })),
      })),
      insert: vi.fn(() => Promise.resolve({ error: null })),
      update: vi.fn(() => ({ eq: vi.fn(() => Promise.resolve({ error: null })) })),
    }
    const fromFn = vi.fn((table: string) => (table === 'assist_pairing_codes' ? pairingChain : devicesChain))
    vi.mocked(createServiceClient).mockReturnValue({ from: fromFn } as any)

    const { POST } = await import('@/app/api/assist/pair/route')
    const res = await POST(
      new Request('http://localhost/api/assist/pair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: SAMPLE_CODE, device_id: 'dev-1', platform: 'mac' }),
      }) as any
    )
    const data = await res.json()
    const str = JSON.stringify(data)
    expect(str).not.toContain(SAMPLE_CODE)
    expect(str).not.toContain('pairing_code')
    expect(str).not.toContain('device_token')
    if (res.status === 200) {
      expect(data).toHaveProperty('access_token')
    }
  })
})
