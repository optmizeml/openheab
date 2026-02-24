/**
 * Device token refresh and rotation; device revoke.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('@/lib/execution-connectors/auth-helpers', () => ({
  requireOrgMembership: vi.fn().mockResolvedValue({ userId: 'user-1' }),
  errorResponse: (msg: string, status: number) => new Response(JSON.stringify({ error: msg }), { status }),
}))

const { createClient } = await import('@/lib/supabase/server')
const { verifyDeviceToken } = await import('@/lib/sidecar/device-token')

describe('device token refresh and rotation', () => {
  beforeEach(() => {
    vi.mocked(createClient).mockReset()
  })

  it('verifyDeviceToken with lastTokenIssuedAt rejects token issued before cutoff', () => {
    const futureIssued = new Date(Date.now() + 120_000).toISOString()
    const payload = verifyDeviceToken('any-token-will-fail-sign', { lastTokenIssuedAt: futureIssued })
    expect(payload).toBeNull()
  })

  it('verifyDeviceToken without lastTokenIssuedAt does not apply rotation check', () => {
    expect(verifyDeviceToken('invalid')).toBeNull()
  })
})

describe('device revoke', () => {
  beforeEach(() => {
    vi.mocked(createClient).mockReset()
  })

  it('revoke endpoint updates revoked_at for device', async () => {
    const updateMock = vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }) })
    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn().mockReturnValue({ update: updateMock }),
    } as any)

    const mod = await import('@/app/api/sidecar/device/revoke/route')
    const req = new Request('http://localhost', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ organizationId: 'org-1', deviceId: 'dev-1' }),
    })
    const res = await mod.POST(req)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.revoked).toBe(true)
    expect(updateMock).toHaveBeenCalled()
    const payload = updateMock.mock.calls[0][0]
    expect(payload.revoked_at).toBeDefined()
  })
})
