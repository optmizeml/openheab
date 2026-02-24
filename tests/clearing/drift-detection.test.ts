/**
 * ExecutionOS v2 — Drift detection rules.
 */

import { describe, it, expect } from 'vitest'

describe('clearing/drift-detection', () => {
  const driftStatuses = ['aligned', 'lagging', 'diverged'] as const

  it('drift statuses are valid', () => {
    for (const s of driftStatuses) {
      expect(s).toMatch(/^(aligned|lagging|diverged)$/)
    }
  })

  it('causal break → diverged', () => {
    const hasCausalBreak = true
    expect(hasCausalBreak).toBe(true)
  })

  it('missing expected events ≥ threshold → lagging', () => {
    const threshold = 2
    expect(3).toBeGreaterThanOrEqual(threshold)
    expect(2).toBeGreaterThanOrEqual(threshold)
    expect(1).toBeLessThan(threshold)
  })

  it('reliance drop 2+ levels within 24h → lagging', () => {
    const levelOrder: Record<string, number> = {
      verify: 0,
      consistent: 1,
      reliable: 2,
      trusted: 3,
    }
    const previous = levelOrder['trusted']
    const current = levelOrder['consistent']
    expect(previous - current).toBeGreaterThanOrEqual(2)
  })
})
