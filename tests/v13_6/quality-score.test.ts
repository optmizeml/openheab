/**
 * V13.6 — Quality score: deterministic formula, clamp 0..100.
 */

import { describe, it, expect } from 'vitest'
import { computeQualityScore } from '@/lib/v13_6/template-quality'

describe('V13.6 quality score', () => {
  it('high install success gets base 40 + success component', () => {
    const s = computeQualityScore(10, 0, 100)
    expect(s).toBeGreaterThanOrEqual(40)
    expect(s).toBeLessThanOrEqual(100)
  })

  it('low conversion (views >= 50, installs < 2) applies penalty', () => {
    const s = computeQualityScore(1, 0, 60)
    expect(s).toBeLessThan(50)
    expect(s).toBeGreaterThanOrEqual(0)
  })

  it('clamp 0..100', () => {
    expect(computeQualityScore(0, 1000, 0)).toBeGreaterThanOrEqual(0)
    expect(computeQualityScore(0, 1000, 0)).toBeLessThanOrEqual(100)
    expect(computeQualityScore(100, 0, 10)).toBeLessThanOrEqual(100)
  })

  it('install_success >= 5 adds 40 to base', () => {
    const withFive = computeQualityScore(5, 0, 0)
    const withFour = computeQualityScore(4, 0, 0)
    expect(withFive).toBeGreaterThanOrEqual(withFour + 35)
  })
})
