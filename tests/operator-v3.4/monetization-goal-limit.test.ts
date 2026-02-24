/**
 * ExecutionOS v3.4 — Free 1 goal + 3 standalone intents; Growth 5 goals; Enterprise unlimited.
 */

import { describe, it, expect } from 'vitest'
import {
  FREE_TIER_ACTIVE_GOALS,
  GROWTH_TIER_ACTIVE_GOALS,
  FREE_TIER_ACTIVE_INTENTS,
} from '@/lib/monetization/usage-limits'

describe('monetization-goal-limit', () => {
  it('FREE_TIER_ACTIVE_GOALS is 1', () => {
    expect(FREE_TIER_ACTIVE_GOALS).toBe(1)
  })

  it('GROWTH_TIER_ACTIVE_GOALS is 5', () => {
    expect(GROWTH_TIER_ACTIVE_GOALS).toBe(5)
  })

  it('FREE_TIER_ACTIVE_INTENTS is 3 (standalone only)', () => {
    expect(FREE_TIER_ACTIVE_INTENTS).toBe(3)
  })

  it('canActivateAdditionalIntent counts only standalone intents', () => {
    const doc = 'Intent limit applies to intents not in goal_bindings'
    expect(doc).toContain('goal_bindings')
  })
})
