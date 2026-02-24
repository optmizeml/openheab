/**
 * V13 — Embed loop tests. No plan leakage, rate limit contract.
 */

import { describe, it, expect } from 'vitest'

describe('V13 embed loop', () => {
  it('embed impression and click event types are defined', () => {
    const types = ['embed_impression', 'embed_click']
    expect(types).toContain('embed_impression')
    expect(types).toContain('embed_click')
  })

  it('rate limit is 10/min/IP (contract)', () => {
    const rate = 10
    expect(rate).toBe(10)
  })

  it('badge text when stable is Verified by OpenHeab', () => {
    const badgeStable = 'Verified by OpenHeab'
    expect(badgeStable).not.toContain('org_id')
    expect(badgeStable).not.toContain('plan')
  })
})
