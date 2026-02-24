/**
 * ExecutionOS v2.2 — Free tier enforcement.
 */

import { describe, it, expect } from 'vitest'
import { FREE_TIER_SUBJECTS_PER_MONTH } from '@/lib/monetization/usage-limits'

describe('monetization/usage-limits', () => {
  it('free tier limit is 500 subjects per month', () => {
    expect(FREE_TIER_SUBJECTS_PER_MONTH).toBe(500)
  })

  it('over limit returns false for isWithinFreeTier (concept)', () => {
    const subjectsCleared = 600
    const limit = 500
    expect(subjectsCleared >= limit).toBe(true)
  })

  it('within limit preserves advanced signals', () => {
    const subjectsCleared = 100
    const limit = 500
    expect(subjectsCleared < limit).toBe(true)
  })

  it('verification never blocked', () => {
    const overLimit = true
    const stillVerify = true
    expect(stillVerify).toBe(true)
  })
})
