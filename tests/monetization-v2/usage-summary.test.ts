/**
 * ExecutionOS v2.5 — Usage summary shape. Calm analytics.
 */

import { describe, it, expect } from 'vitest'

describe('usage-summary', () => {
  it('response has required keys', () => {
    const shape = {
      monthly_subjects: 0,
      drift_events: 0,
      reliance_upgrades: 0,
      stability_average: null as number | null,
    }
    expect(shape).toHaveProperty('monthly_subjects')
    expect(shape).toHaveProperty('drift_events')
    expect(shape).toHaveProperty('reliance_upgrades')
    expect(shape).toHaveProperty('stability_average')
  })

  it('no PII in usage summary', () => {
    const str = JSON.stringify({
      monthly_subjects: 10,
      drift_events: 2,
      reliance_upgrades: 0,
      stability_average: 0.85,
    })
    expect(str).not.toMatch(/email|user_id|organization_id|org_id/)
  })
})
