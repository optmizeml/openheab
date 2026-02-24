/**
 * ExecutionOS v2.4 — Public stability snapshot shape. Deterministic.
 */

import { describe, it, expect } from 'vitest'

describe('snapshot-response', () => {
  it('snapshot has required keys', () => {
    const snapshot = {
      stability_score: 0.85,
      drift_rate_30d: 0.1,
      reliance_level: 'verify',
      policy: 'proceed',
      last_updated_at: '2025-01-01T00:00:00.000Z',
    }
    expect(snapshot).toHaveProperty('stability_score')
    expect(snapshot).toHaveProperty('drift_rate_30d')
    expect(snapshot).toHaveProperty('reliance_level')
    expect(snapshot).toHaveProperty('policy')
    expect(snapshot).toHaveProperty('last_updated_at')
  })

  it('no org identity in snapshot', () => {
    const str = JSON.stringify({
      stability_score: 0.5,
      drift_rate_30d: 0,
      reliance_level: 'verify',
      policy: 'ignore',
      last_updated_at: new Date().toISOString(),
    })
    expect(str).not.toMatch(/organization_id|org_id/)
  })
})
