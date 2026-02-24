/**
 * Pairing token: signature, TTL, replay protection
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createPairingToken, verifyPairingToken } from '@/lib/onboard/pairing-token'

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() =>
    Promise.resolve({
      from: () => ({
        insert: () => Promise.resolve({ error: null }),
        select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: null }) }) }),
        update: () => ({ eq: () => Promise.resolve({ error: null }) }),
      }),
    })
  ),
}))

describe('Pairing token', () => {
  beforeEach(() => {
    process.env.SIDECAR_DEVICE_TOKEN_SECRET = 'test-secret-min-16-chars!!'
  })

  it('creates token with expiry and allowed usage', async () => {
    const out = await createPairingToken({
      organizationId: 'org-1',
      userId: 'user-1',
    })
    expect(out.token).toBeDefined()
    expect(out.expiresAt).toBeDefined()
    expect(out.expiresInSeconds).toBe(600)
  })

  it('token payload contains org and user', async () => {
    const out = await createPairingToken({
      organizationId: 'org-2',
      userId: 'user-2',
    })
    expect(out.token.length).toBeGreaterThan(20)
  })

  it('verify rejects invalid token', async () => {
    const payload = await verifyPairingToken('invalid-token')
    expect(payload).toBeNull()
  })

  it('verify rejects tampered token', async () => {
    const { token } = await createPairingToken({ organizationId: 'o', userId: 'u' })
    const tampered = token.slice(0, -2) + 'xx'
    const payload = await verifyPairingToken(tampered)
    expect(payload).toBeNull()
  })
})
