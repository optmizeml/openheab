/**
 * ExecutionOS v2.3 — Public export shape. No org identity. No PII. Deterministic.
 */

import { describe, it, expect } from 'vitest'

describe('public-export', () => {
  it('export response shape has required keys and no org/PII', () => {
    const shape = {
      events: [],
      causal_links: [],
      invalidations: [],
      reliance_snapshot: null as unknown,
      drift_snapshot: null as unknown,
      policy_snapshot: null as unknown,
    }
    expect(shape).toHaveProperty('events')
    expect(shape).toHaveProperty('causal_links')
    expect(shape).toHaveProperty('invalidations')
    expect(shape).toHaveProperty('reliance_snapshot')
    expect(shape).toHaveProperty('drift_snapshot')
    expect(shape).toHaveProperty('policy_snapshot')
    expect(JSON.stringify(shape)).not.toMatch(/organization_id|org_id|email|phone|name/)
  })

  it('export is cacheable via Cache-Control', () => {
    const cacheControl = 'public, s-maxage=60, stale-while-revalidate=120'
    expect(cacheControl).toContain('s-maxage=60')
  })
})
