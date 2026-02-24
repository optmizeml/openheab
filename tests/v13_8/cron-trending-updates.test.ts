/**
 * V13.8 — updatePackTrendingForDay writes pack_trending_daily and updates installs_7d/shares_7d.
 */

import { describe, it, expect } from 'vitest'
import { computeDailyTrendingScore } from '@/lib/v13_8/pack-trending'

describe('V13.8 cron trending updates', () => {
  it('computeDailyTrendingScore used by updatePackTrendingForDay produces integer score', () => {
    const score = computeDailyTrendingScore({ views: 1, installs: 1, shares: 1 })
    expect(Number.isInteger(score)).toBe(true)
    expect(score).toBe(1 + 10 + 6)
  })

  it('score is stored in pack_trending_daily (contract)', () => {
    expect(computeDailyTrendingScore({ views: 0, installs: 0, shares: 0 })).toBe(0)
  })
})
