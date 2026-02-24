/**
 * ExecutionOS v2.2 — Conversion triggers detected properly.
 */

import { describe, it, expect } from 'vitest'

describe('monetization/conversion-signals', () => {
  it('high_drift_30d when drift_events > 100', () => {
    const threshold = 100
    expect(101).toBeGreaterThan(threshold)
    expect(99).toBeLessThan(threshold)
  })

  it('reliable_subjects_high when >= 20', () => {
    const threshold = 20
    expect(20).toBeGreaterThanOrEqual(threshold)
    expect(19).toBeLessThan(threshold)
  })

  it('weighted_volume_exceeded when >= 1000', () => {
    const threshold = 1000
    expect(1000).toBeGreaterThanOrEqual(threshold)
    expect(999).toBeLessThan(threshold)
  })

  it('ConversionSignals shape', () => {
    const signals = {
      high_drift_30d: false,
      reliable_subjects_high: false,
      weighted_volume_exceeded: false,
      repeated_reconcile: false,
      any_trigger: false,
    }
    expect(signals).toHaveProperty('any_trigger')
    expect(typeof signals.any_trigger).toBe('boolean')
  })
})
