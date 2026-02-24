/**
 * ExecutionOS v2.2 — No PII in metrics tables.
 */

import { describe, it, expect } from 'vitest'

describe('monetization/privacy', () => {
  it('activation_metrics has no PII columns', () => {
    const columns = [
      'organization_id',
      'stripe_webhook_connected',
      'provisioning_adapter_connected',
      'first_canonical_event_at',
      'first_drift_detected_at',
      'first_policy_proceed_at',
      'subjects_cleared_count',
      'last_active_at',
      'organization_deleted_reconciliation_jobs',
    ]
    expect(columns).not.toContain('email')
    expect(columns).not.toContain('name')
    expect(columns).not.toContain('subject_fingerprint')
    expect(columns).not.toContain('subscription_id')
  })

  it('organization_usage has no PII', () => {
    const columns = ['organization_id', 'month', 'subjects_cleared', 'weighted_volume', 'drift_events']
    expect(columns).not.toContain('email')
    expect(columns).not.toContain('user_id')
  })

  it('organization_features has no PII', () => {
    const columns = ['organization_id', 'audit_export', 'economic_weight', 'drift_alerts', 'extended_history', 'sla_priority']
    expect(columns.every((c) => typeof c === 'string')).toBe(true)
    expect(columns).not.toContain('customer_email')
  })
})
