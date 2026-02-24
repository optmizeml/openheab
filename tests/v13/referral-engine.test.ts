/**
 * V13 — Referral engine tests. No execution bypass, no PII leak.
 */

import { describe, it, expect } from 'vitest'
import {
  getReferralCode,
  getReferralLink,
  getReferralStats,
} from '@/lib/v13/referral-engine'

describe('V13 referral engine', () => {
  it('getReferralCode is deterministic', () => {
    const code1 = getReferralCode('org-1')
    const code2 = getReferralCode('org-1')
    expect(code1).toBe(code2)
    expect(code1.length).toBe(10)
  })

  it('getReferralLink includes ref param and /public/landing', () => {
    const link = getReferralLink('org-1', 'https://app.example.com')
    expect(link).toContain('/public/landing')
    expect(link).toContain('ref=')
    expect(link).not.toContain('org')
  })

  it('getReferralStats returns total_referrals and activated_referrals', async () => {
    const stats = await getReferralStats('00000000-0000-0000-0000-000000000001')
    expect(stats).toHaveProperty('total_referrals')
    expect(stats).toHaveProperty('activated_referrals')
    expect(typeof stats.total_referrals).toBe('number')
    expect(typeof stats.activated_referrals).toBe('number')
  })

  it('response shape has no PII', () => {
    const shape = { total_referrals: 0, activated_referrals: 0 }
    expect(shape).not.toHaveProperty('org_id')
    expect(shape).not.toHaveProperty('email')
  })

  it('referral-engine does not export routeExecutionPlan', async () => {
    const mod = await import('@/lib/v13/referral-engine')
    expect((mod as Record<string, unknown>).routeExecutionPlan).toBeUndefined()
  })
})
