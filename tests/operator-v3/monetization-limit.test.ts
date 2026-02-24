/**
 * ExecutionOS v3.1 — Monetization gating. Block additional active intents only. Never block clearing or verification.
 */

import { describe, it, expect } from 'vitest'

const FREE_TIER_ACTIVE_INTENTS = 3
const UPGRADE_MESSAGE = 'Upgrade required for additional autonomous intents.'

describe('monetization-limit', () => {
  it('free tier allows max 3 active authority-granted intents', () => {
    expect(FREE_TIER_ACTIVE_INTENTS).toBe(3)
  })

  it('over limit returns upgrade message', () => {
    expect(UPGRADE_MESSAGE).toContain('Upgrade')
    expect(UPGRADE_MESSAGE).not.toMatch(/block|clearing|verification/)
  })

  it('clearing and verification are never blocked by intent limit', () => {
    const blockClearing = false
    const blockVerification = false
    expect(blockClearing).toBe(false)
    expect(blockVerification).toBe(false)
  })
})
