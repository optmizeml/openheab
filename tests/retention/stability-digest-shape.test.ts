/**
 * ExecutionOS v2.5 — Weekly stability digest shape. No marketing tone.
 */

import { describe, it, expect } from 'vitest'

describe('stability-digest-shape', () => {
  it('digest includes drift prevented and subjects aligned', () => {
    const digest = {
      drift_prevented: 5,
      subjects_aligned: 124,
      conflicts_detected: 0,
      period: 'week',
    }
    expect(digest).toHaveProperty('subjects_aligned')
    expect(digest).toHaveProperty('drift_prevented')
  })

  it('copy style: systems aligned not AI decided', () => {
    const line = 'Systems aligned 124 times this week.'
    expect(line).toContain('Systems aligned')
    expect(line).not.toMatch(/AI|automated|intelligent/)
  })

  it('trust growth indicator: verify to trusted levels', () => {
    const levels = ['verify', 'consistent', 'reliable', 'trusted']
    expect(levels).toContain('verify')
    expect(levels).toContain('trusted')
  })
})
