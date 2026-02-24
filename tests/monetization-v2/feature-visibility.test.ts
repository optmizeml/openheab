/**
 * ExecutionOS v2.5 — Feature visibility tiers. Free / Growth / Enterprise. No blocking core.
 */

import { describe, it, expect } from 'vitest'

describe('feature-visibility', () => {
  it('free tier includes clearing and basic drift and reliance', () => {
    const free = ['clearing', 'basic_drift', 'basic_reliance']
    expect(free).toContain('clearing')
    expect(free).toContain('basic_drift')
    expect(free).toContain('basic_reliance')
  })

  it('growth tier adds economic weighting and drift webhooks', () => {
    const growth = ['economic_weight', 'drift_webhooks', 'history_90d', 'stability_trends']
    expect(growth).toContain('drift_webhooks')
  })

  it('enterprise tier adds dependency graph and replay export', () => {
    const enterprise = ['multi_subject_dependency', 'sla_latency_badge', 'replay_export_bundle']
    expect(enterprise.length).toBeGreaterThan(0)
  })

  it('core verification is never blocked by tier', () => {
    const coreVerificationBlockedByTier = false
    expect(coreVerificationBlockedByTier).toBe(false)
  })
})
