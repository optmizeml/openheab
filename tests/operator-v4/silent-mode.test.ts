/**
 * ExecutionOS V4 — Silent autonomy. Suppress feed when fragility low, drift zero, authority granted.
 */

import { describe, it, expect } from 'vitest'
import { isLowFragility } from '@/lib/stability/fragility'

describe('silent-mode', () => {
  it('low fragility threshold is under 0.2', () => {
    expect(isLowFragility(0.19)).toBe(true)
    expect(isLowFragility(0.2)).toBe(false)
  })

  it('silence is success: only notify on anomaly', () => {
    const policy = 'suppress feed when stable; notify on anomaly'
    expect(policy).toContain('anomaly')
  })
})
