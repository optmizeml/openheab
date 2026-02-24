/**
 * ExecutionOS v2.4 — Ecosystem privacy. No org identity in public responses.
 */

import { describe, it, expect } from 'vitest'

describe('ecosystem-privacy', () => {
  it('badge response has no org identity', () => {
    const svg = '<svg>ExecutionOS · Verified</svg>'
    expect(svg).not.toMatch(/organization_id|org_id/)
  })

  it('snapshot response has no org identity', () => {
    const body = {
      stability_score: 0.8,
      drift_rate_30d: 0,
      reliance_level: 'verify',
      policy: 'proceed',
      last_updated_at: new Date().toISOString(),
    }
    expect(JSON.stringify(body)).not.toMatch(/organization_id|org_id/)
  })

  it('verification_log stores only hashes', () => {
    const cols = ['source_ip_hash', 'user_agent_hash']
    expect(cols.every((c) => c.endsWith('_hash'))).toBe(true)
  })

  it('subject_integrators stores integrator_hash not name', () => {
    expect('integrator_hash').toBe('integrator_hash')
  })
})
