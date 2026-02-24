/**
 * ExecutionOS v2.4 — Signed clearing references. Deterministic.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  signClearingReference,
  buildSignedClearingUrl,
  verifyClearingSignature,
} from '@/lib/clearing/signed-reference'

describe('signed-reference', () => {
  beforeEach(() => {
    vi.stubEnv('CLEARING_PUBLIC_SECRET', 'test-secret')
  })

  it('signClearingReference returns sig and ts', () => {
    const { sig, ts } = signClearingReference('ev_1')
    expect(typeof sig).toBe('string')
    expect(sig.length).toBeGreaterThan(0)
    expect(/^[0-9]+$/.test(ts)).toBe(true)
  })

  it('same eventId produces same sig for same timestamp', () => {
    const a = signClearingReference('ev_1')
    const b = signClearingReference('ev_1')
    expect(a.sig).toBe(b.sig)
    expect(a.ts).toBe(b.ts)
  })

  it('buildSignedClearingUrl includes sig and ts', () => {
    const url = buildSignedClearingUrl('https://example.com', 'ev_1')
    expect(url).toContain('/api/public/clearing/ev_1')
    expect(url).toMatch(/\?sig=[a-f0-9]+&ts=\d+/)
  })

  it('verifyClearingSignature returns true for valid sig', () => {
    const { sig, ts } = signClearingReference('ev_1')
    expect(verifyClearingSignature('ev_1', sig, ts)).toBe(true)
  })

  it('verifyClearingSignature returns false for wrong eventId', () => {
    const { sig, ts } = signClearingReference('ev_1')
    expect(verifyClearingSignature('ev_2', sig, ts)).toBe(false)
  })

  it('verifyClearingSignature returns false when sig or ts missing', () => {
    expect(verifyClearingSignature('ev_1', null, '123')).toBe(false)
    expect(verifyClearingSignature('ev_1', 'abc', null)).toBe(false)
  })
})
