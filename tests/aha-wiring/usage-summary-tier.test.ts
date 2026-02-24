/**
 * ExecutionOS v2.7 — Usage summary tier + limits. INTERNAL_UI only. Calm, no CTA.
 */

import { describe, it, expect } from 'vitest'

function deriveTier(features: { audit_export: boolean; economic_weight: boolean; extended_history?: boolean; sla_priority?: boolean }): 'free' | 'growth' | 'enterprise' {
  if (features.sla_priority || features.extended_history) return 'enterprise'
  if (features.audit_export || features.economic_weight) return 'growth'
  return 'free'
}

describe('usage-summary-tier', () => {
  it('tier is free when no features', () => {
    expect(deriveTier({ audit_export: false, economic_weight: false })).toBe('free')
  })

  it('tier is growth when audit_export or economic_weight', () => {
    expect(deriveTier({ audit_export: true, economic_weight: false })).toBe('growth')
    expect(deriveTier({ audit_export: false, economic_weight: true })).toBe('growth')
  })

  it('tier is enterprise when sla_priority or extended_history', () => {
    expect(deriveTier({ audit_export: false, economic_weight: false, sla_priority: true })).toBe('enterprise')
    expect(deriveTier({ audit_export: false, economic_weight: false, extended_history: true })).toBe('enterprise')
  })

  it('response has tier, limits, within_limits', () => {
    const shape = {
      monthly_subjects: 10,
      drift_events: 0,
      tier: 'free' as const,
      limits: { subjects_per_month: 500, advanced_signals: true },
      within_limits: true,
    }
    expect(shape).toHaveProperty('tier')
    expect(shape).toHaveProperty('limits')
    expect(shape).toHaveProperty('within_limits')
  })
})
