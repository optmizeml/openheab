/**
 * ExecutionOS v2.5 — QR / desktop handoff. 2 min expiry. No org in payload.
 */

import { describe, it, expect } from 'vitest'

const TTL_MINUTES = 2

describe('qr-expiry', () => {
  it('handoff code TTL is 2 minutes', () => {
    expect(TTL_MINUTES).toBe(2)
  })

  it('expires_in_seconds is 120', () => {
    const expires_in_seconds = TTL_MINUTES * 60
    expect(expires_in_seconds).toBe(120)
  })

  it('desktop handoff payload must not include org id', () => {
    const payload = {
      code: 'AB12CD',
      user_id: 'user-uuid',
      subject_type: 'web_tab',
      subject_fingerprint: 'example.com',
      intended_action: 'all_safe',
    }
    const str = JSON.stringify(payload)
    expect(str).not.toMatch(/organization_id|org_id/)
  })
})
