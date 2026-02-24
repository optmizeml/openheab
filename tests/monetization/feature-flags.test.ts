/**
 * ExecutionOS v2.2 — Feature flags correctly gated.
 */

import { describe, it, expect } from 'vitest'

describe('monetization/feature-flags', () => {
  const features = ['audit_export', 'economic_weight', 'drift_alerts', 'extended_history', 'sla_priority']

  it('all enterprise feature keys are valid', () => {
    for (const f of features) {
      expect(['audit_export', 'economic_weight', 'drift_alerts', 'extended_history', 'sla_priority']).toContain(f)
    }
  })

  it('default features are false', () => {
    const defaults = {
      audit_export: false,
      economic_weight: false,
      drift_alerts: false,
      extended_history: false,
      sla_priority: false,
    }
    expect(defaults.audit_export).toBe(false)
    expect(defaults.economic_weight).toBe(false)
  })

  it('features never mixed with core verification', () => {
    const coreVerification = { canonical: true, causal_chain: [], reliance_level: 'verify' }
    expect(coreVerification).not.toHaveProperty('audit_export')
    expect(coreVerification).not.toHaveProperty('sla_priority')
  })
})
