/**
 * ExecutionOS v2.4 — Trust compression score. Deterministic formula.
 */

import { describe, it, expect } from 'vitest'
import { computeTrustCompression } from '@/lib/clearing/trust-compression'

describe('trust-compression', () => {
  it('formula 1/(1+drift_rate+(1-stability_score)) in [0,1]', () => {
    const t = computeTrustCompression(1, 0)
    expect(t).toBeGreaterThanOrEqual(0)
    expect(t).toBeLessThanOrEqual(1)
  })

  it('higher stability and lower drift => higher score', () => {
    const high = computeTrustCompression(0.9, 0.1)
    const low = computeTrustCompression(0.2, 0.8)
    expect(high).toBeGreaterThan(low)
  })

  it('purely informational range', () => {
    expect(computeTrustCompression(0.5, 0.5)).toBeGreaterThan(0)
    expect(computeTrustCompression(0.5, 0.5)).toBeLessThanOrEqual(1)
  })
})
