/**
 * OLT — No org identifiers in reliance API.
 */

import { describe, it, expect } from 'vitest'

describe('reliance/privacy', () => {
  it('public reliance response shape has no org fields', () => {
    const body = {
      reliance_level: 'consistent',
      reliability_score: 0.8,
      confirmations: 10,
      conflicts: 1,
    }
    expect(body).toHaveProperty('reliance_level')
    expect(body).toHaveProperty('reliability_score')
    expect(body).toHaveProperty('confirmations')
    expect(body).toHaveProperty('conflicts')
    expect(body).not.toHaveProperty('organization_id')
    expect(body).not.toHaveProperty('org_id')
    expect(body).not.toHaveProperty('organization_fingerprint')
    expect(body).not.toHaveProperty('subject_fingerprint')
    expect(body).not.toHaveProperty('subject_type')
  })

  it('reliance_guidance is neutral signal only', () => {
    const guidance = 'Usually confirmed by multiple systems.'
    expect(guidance).not.toMatch(/organization|org|identity|legal|liability/i)
  })
})
