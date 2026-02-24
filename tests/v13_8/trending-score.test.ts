/**
 * V13.8 — computeDailyTrendingScore deterministic, clamps and weights correct.
 */

import { describe, it, expect } from 'vitest'
import { computeDailyTrendingScore } from '@/lib/v13_8/pack-trending'

describe('V13.8 trending score', () => {
  it('score is deterministic for same input', () => {
    const a = computeDailyTrendingScore({ views: 10, installs: 2, shares: 1 })
    const b = computeDailyTrendingScore({ views: 10, installs: 2, shares: 1 })
    expect(a).toBe(b)
  })

  it('weights: installs*10 + shares*6 + views*1', () => {
    expect(computeDailyTrendingScore({ views: 0, installs: 1, shares: 0 })).toBe(10)
    expect(computeDailyTrendingScore({ views: 0, installs: 0, shares: 1 })).toBe(6)
    expect(computeDailyTrendingScore({ views: 1, installs: 0, shares: 0 })).toBe(1)
    expect(computeDailyTrendingScore({ views: 5, installs: 2, shares: 1 })).toBe(5 + 20 + 6)
  })

  it('clamps to 0..1_000_000', () => {
    expect(computeDailyTrendingScore({ views: -1, installs: 0, shares: 0 })).toBe(0)
    expect(computeDailyTrendingScore({ views: 0, installs: 0, shares: 0 })).toBe(0)
    const huge = computeDailyTrendingScore({ views: 1e7, installs: 1e7, shares: 1e7 })
    expect(huge).toBeLessThanOrEqual(1_000_000)
    expect(huge).toBe(1_000_000)
  })
})
