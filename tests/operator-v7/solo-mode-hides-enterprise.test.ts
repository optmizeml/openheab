/**
 * V7 — Solo Mode Hides Enterprise Features
 */

import { describe, it, expect } from 'vitest'
import { shouldHideForSolo } from '@/lib/org/v7-profile-type'

describe('V7 Solo Mode Hides Enterprise', () => {
  it('should hide enterprise features for solo mode', () => {
    expect(shouldHideForSolo('audit_export', 'solo')).toBe(true)
    expect(shouldHideForSolo('sla_metrics', 'solo')).toBe(true)
    expect(shouldHideForSolo('cross_org_links', 'solo')).toBe(true)
    expect(shouldHideForSolo('contracts', 'solo')).toBe(true)
    expect(shouldHideForSolo('fragility_metrics', 'solo')).toBe(true)
    expect(shouldHideForSolo('health_dashboards', 'solo')).toBe(true)
  })

  it('should show enterprise features for business/enterprise', () => {
    expect(shouldHideForSolo('audit_export', 'business')).toBe(false)
    expect(shouldHideForSolo('audit_export', 'enterprise')).toBe(false)
  })
})
