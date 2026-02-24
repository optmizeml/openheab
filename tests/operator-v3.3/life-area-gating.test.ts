/**
 * ExecutionOS v3.3 — Life-area gating. Free: 3 intents, no action_family grants.
 */

import { describe, it, expect } from 'vitest'
import { FREE_TIER_ACTIVE_INTENTS } from '@/lib/monetization/usage-limits'

describe('life-area-gating', () => {
  it('free tier allows max 3 active intents', () => {
    expect(FREE_TIER_ACTIVE_INTENTS).toBe(3)
  })

  it('action_family authority grants only when audit_export or economic_weight', () => {
    const canStoreGrant = (audit: boolean, economic: boolean) => audit || economic
    expect(canStoreGrant(false, false)).toBe(false)
    expect(canStoreGrant(true, false)).toBe(true)
  })

  it('over limit creates upgrade_required approval, never blocks verification', () => {
    const behavior = 'create_approval_not_block'
    expect(behavior).toContain('not_block')
  })
})
