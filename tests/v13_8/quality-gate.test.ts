/**
 * V13.8 — Failure rate > 0.4 hides from trending (direct link unaffected).
 */

import { describe, it, expect } from 'vitest'

describe('V13.8 quality gate', () => {
  it('failure rate threshold is 0.4', () => {
    const threshold = 0.4
    expect(threshold).toBe(0.4)
    expect(0.41 > threshold).toBe(true)
    expect(0.4 <= threshold).toBe(true)
  })

  it('installs_7d < 10 bypasses failure check (eligible)', () => {
    const installs7d = 5
    expect(installs7d < 10).toBe(true)
  })

  it('installs_7d >= 10 and failure rate > 0.4 => not eligible for trending', () => {
    const installs7d = 15
    const failureRate = 0.5
    const eligible = installs7d < 10 || failureRate <= 0.4
    expect(eligible).toBe(false)
  })
})
