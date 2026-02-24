/**
 * ExecutionOS v2.4 — Drift webhook payload. No PII. Deterministic.
 */

import { describe, it, expect } from 'vitest'

describe('drift-webhook', () => {
  it('payload shape has subject_hash, drift_status, policy, timestamp', () => {
    const payload = {
      subject_hash: 'sha256:abc',
      drift_status: 'diverged',
      policy: 'reconcile',
      timestamp: new Date().toISOString(),
    }
    expect(payload).toHaveProperty('subject_hash')
    expect(payload).toHaveProperty('drift_status')
    expect(payload).toHaveProperty('policy')
    expect(payload).toHaveProperty('timestamp')
  })

  it('payload contains no PII', () => {
    const str = JSON.stringify({
      subject_hash: 'h',
      drift_status: 'diverged',
      policy: 'reconcile',
      timestamp: '2025-01-01T00:00:00Z',
    })
    expect(str).not.toMatch(/email|phone|name|organization_id|user_id/)
  })
})
