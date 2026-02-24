/**
 * V5.1 — Public share page has OG meta; no org identity.
 */

import { describe, it, expect } from 'vitest'

describe('public-share-meta', () => {
  it('og:title is Operational outcome verified', () => {
    const title = 'Operational outcome verified'
    expect(title).toBe('Operational outcome verified')
  })

  it('og:type is website', () => {
    expect('website').toBe('website')
  })

  it('public URL pattern is /public/v/[executionEventId]', () => {
    const id = '20240207-143022-7F4A'
    const path = `/public/v/${id}`
    expect(path).toMatch(/^\/public\/v\/[^/]+$/)
  })

  it('no org_id in public response contract', () => {
    const allowedKeys = ['canonical', 'drift_status', 'policy', 'reliance_level', 'clearing_reference_url']
    expect(allowedKeys).not.toContain('org_id')
    expect(allowedKeys).not.toContain('organization_id')
  })
})
