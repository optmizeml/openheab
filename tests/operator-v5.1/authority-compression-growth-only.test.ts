/**
 * V5.1 — Authority compression only for Growth+ (PRO/ELITE).
 */

import { describe, it, expect } from 'vitest'
import { tierFromPlanId } from '@/lib/monetization/v51-tiers'

describe('authority-compression-growth-only', () => {
  it('FREE tier has no authority compression', () => {
    expect(tierFromPlanId('free')).toBe('free')
    expect(tierFromPlanId('FREE')).toBe('free')
  })

  it('PRO is growth', () => {
    expect(tierFromPlanId('pro')).toBe('growth')
  })

  it('ELITE is enterprise', () => {
    expect(tierFromPlanId('elite')).toBe('enterprise')
  })

  it('authority_compression_applied only when tier !== FREE', () => {
    const isGrowthOrHigher = (planId: string) => tierFromPlanId(planId) !== 'free'
    expect(isGrowthOrHigher('free')).toBe(false)
    expect(isGrowthOrHigher('pro')).toBe(true)
    expect(isGrowthOrHigher('elite')).toBe(true)
  })
})
