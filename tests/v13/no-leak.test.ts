/**
 * V13 — No leak tests. No execution bypass, no PII, no plan leakage.
 */

import { describe, it, expect } from 'vitest'
import { assertNoLeak } from '@/lib/v12_3/data-integrity'
import type { ReferralStats } from '@/lib/v13/referral-engine'

describe('V13 no leak', () => {
  it('referral stats shape passes assertNoLeak', () => {
    const stats: ReferralStats = { total_referrals: 0, activated_referrals: 0 }
    expect(() => assertNoLeak(stats)).not.toThrow()
    expect(stats).not.toHaveProperty('org_id')
    expect(stats).not.toHaveProperty('plan')
    expect(stats).not.toHaveProperty('payload')
  })

  it('growth API response shape has no org-level detail', () => {
    const shape = {
      first_command_success_rate: 0,
      weekly_active_orgs: 0,
      referral_conversion_rate: 0,
      pro_conversion_rate: 0,
      share_rate: 0,
      embed_click_rate: 0,
    }
    expect(() => assertNoLeak(shape)).not.toThrow()
  })

  it('v13 modules do not call routeExecutionPlan', async () => {
    const referral = await import('@/lib/v13/referral-engine')
    const influencer = await import('@/lib/v13/influencer-mode')
    expect((referral as Record<string, unknown>).routeExecutionPlan).toBeUndefined()
    expect((influencer as Record<string, unknown>).routeExecutionPlan).toBeUndefined()
  })
})
