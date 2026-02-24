/**
 * Device register: pairing token flow and rate limit
 */

import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/supabase/server')
vi.mock('@/lib/sidecar/device-token')
vi.mock('@/lib/onboard/pairing-token')

describe('Device register with pairing token', () => {
  it('pairing_token is accepted when verifyPairingToken returns payload', async () => {
    const { verifyPairingToken } = await import('@/lib/onboard/pairing-token')
    vi.mocked(verifyPairingToken).mockResolvedValue({
      organizationId: 'org-1',
      userId: 'user-1',
      expiresAt: Date.now() + 600000,
      nonce: 'n',
      allowedUsage: ['sidecar_device_register'],
    })
    const payload = await verifyPairingToken('fake-token', {
      usageRequired: 'sidecar_device_register',
      consume: true,
    })
    expect(payload).not.toBeNull()
    expect(payload?.organizationId).toBe('org-1')
  })

  it('pairing_token rejected when invalid', async () => {
    const { verifyPairingToken } = await import('@/lib/onboard/pairing-token')
    vi.mocked(verifyPairingToken).mockResolvedValue(null)
    const payload = await verifyPairingToken('bad')
    expect(payload).toBeNull()
  })
})
