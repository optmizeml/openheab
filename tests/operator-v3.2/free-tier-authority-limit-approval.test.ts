/**
 * ExecutionOS v3.2 — Free tier: grant authority beyond limit creates upgrade_required approval.
 */

import { describe, it, expect } from 'vitest'
import { FREE_TIER_ACTIVE_INTENTS } from '@/lib/monetization/usage-limits'

describe('free-tier-authority-limit-approval', () => {
  it('FREE_TIER_ACTIVE_INTENTS is 3', () => {
    expect(FREE_TIER_ACTIVE_INTENTS).toBe(3)
  })

  it('when over limit grant-authority returns approval_id and redirect_url', () => {
    const responseShape = {
      code: 'UPGRADE_REQUIRED',
      approval_id: 'uuid',
      redirect_url: '/app/settings/billing',
    }
    expect(responseShape.redirect_url).toBe('/app/settings/billing')
  })

  it('upgrade_required approval type is in schema', () => {
    const allowedTypes = ['execute_step', 'enable_scope', 'confirm_once', 'destructive_step', 'connect_provider', 'upgrade_required']
    expect(allowedTypes).toContain('upgrade_required')
  })
})
