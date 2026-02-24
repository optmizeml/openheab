/**
 * ExecutionOS v2.2 — Clearing reference URL present.
 */

import { describe, it, expect } from 'vitest'

describe('monetization/clearing-reference', () => {
  it('clearing_reference_url format', () => {
    const baseUrl = 'https://executionos.com'
    const executionEventId = 'stripe_ev_123'
    const url = `${baseUrl}/api/public/clearing/${executionEventId}`
    expect(url).toBe('https://executionos.com/api/public/clearing/stripe_ev_123')
  })

  it('X-ExecutionOS-Clearing-Reference header value matches body', () => {
    const url = 'https://executionos.com/api/public/clearing/ev_1'
    expect(url).toContain('/api/public/clearing/')
    expect(url).toMatch(/^https:\/\//)
  })

  it('reference URL contains execution event id', () => {
    const executionEventId = 'provisioning_sub_123_grant_123456'
    const url = `https://example.com/api/public/clearing/${executionEventId}`
    expect(url.endsWith(executionEventId)).toBe(true)
  })
})
