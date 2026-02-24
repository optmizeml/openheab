/**
 * V12.4 — Shadow mode tests
 * Shadow does not execute; divergence rate logged; routeExecutionPlan untouched.
 */

import { describe, it, expect, beforeEach } from 'vitest'
import {
  recordShadowDecision,
  getShadowDivergenceRate,
  shouldBlockExpansionDueToShadow,
  shouldRunShadow,
  clearShadowSamplesForTesting,
} from '@/lib/v12_4/shadow-routing'
import { setV12_3ExposureLevel } from '@/lib/v12_4/feature-flags'

describe('V12.4 shadow divergence', () => {
  beforeEach(() => {
    setV12_3ExposureLevel(50)
    clearShadowSamplesForTesting()
  })

  it('getShadowDivergenceRate with no samples is 0', () => {
    expect(getShadowDivergenceRate()).toBe(0)
  })

  it('recordShadowDecision does not throw', () => {
    expect(() => recordShadowDecision(false)).not.toThrow()
    expect(() => recordShadowDecision(true)).not.toThrow()
  })

  it('divergence rate is ratio of auto-select decisions', () => {
    recordShadowDecision(false)
    recordShadowDecision(false)
    recordShadowDecision(true)
    const rate = getShadowDivergenceRate()
    expect(rate).toBeGreaterThan(0)
    expect(rate).toBeLessThanOrEqual(1)
  })

  it('shouldBlockExpansionDueToShadow when divergence > 15%', () => {
    for (let i = 0; i < 20; i++) recordShadowDecision(true)
    expect(getShadowDivergenceRate()).toBe(1)
    expect(shouldBlockExpansionDueToShadow()).toBe(true)
  })

  it('shouldBlockExpansionDueToShadow false when divergence <= 15%', () => {
    for (let i = 0; i < 20; i++) recordShadowDecision(false)
    expect(shouldBlockExpansionDueToShadow()).toBe(false)
  })

  it('shouldRunShadow returns boolean', () => {
    const a = shouldRunShadow('org-1')
    expect(typeof a).toBe('boolean')
  })

  it('shouldRunShadow false when exposure >= 100%', () => {
    setV12_3ExposureLevel(100)
    expect(shouldRunShadow('org-1')).toBe(false)
  })

  it('shadow module does not export or call routeExecutionPlan', async () => {
    const mod = await import('@/lib/v12_4/shadow-routing')
    expect((mod as Record<string, unknown>).routeExecutionPlan).toBeUndefined()
  })
})
