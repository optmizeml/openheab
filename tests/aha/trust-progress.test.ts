/**
 * ExecutionOS v2.6 — Trust Progress. Verify → Consistent → Reliable → Trusted.
 */

import { describe, it, expect } from 'vitest'

const LEVELS = ['Verify', 'Consistent', 'Reliable', 'Trusted']

describe('trust-progress', () => {
  it('levels are four and ordered', () => {
    expect(LEVELS).toHaveLength(4)
    expect(LEVELS[0]).toBe('Verify')
    expect(LEVELS[3]).toBe('Trusted')
  })

  it('confidence improved when current > previous', () => {
    const currentIdx = LEVELS.indexOf('Reliable')
    const previousIdx = LEVELS.indexOf('Verify')
    expect(currentIdx).toBeGreaterThan(previousIdx)
  })
})
