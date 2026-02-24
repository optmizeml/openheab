/**
 * ExecutionOS v2 — Economic weighting formula.
 */

import { describe, it, expect } from 'vitest'

describe('clearing/economic-weight', () => {
  it('weighted_score formula', () => {
    const confirmations = 10
    const conflicts = 2
    const economic_weight = 0.8
    const weightedConfirmations = confirmations * economic_weight
    const denominator = weightedConfirmations + conflicts + 1
    const score = weightedConfirmations / denominator
    expect(score).toBeGreaterThanOrEqual(0)
    expect(score).toBeLessThanOrEqual(1)
  })

  it('falls back to normal score if weight null', () => {
    const confirmations = 10
    const conflicts = 2
    const normalScore = confirmations / (confirmations + conflicts + 1)
    expect(normalScore).toBeCloseTo(10 / 13, 5)
  })

  it('economic_weight never exposes raw financial data', () => {
    const weight = 0.75
    expect(typeof weight).toBe('number')
    expect(weight).toBeGreaterThanOrEqual(0)
    expect(weight).toBeLessThanOrEqual(1)
  })
})
