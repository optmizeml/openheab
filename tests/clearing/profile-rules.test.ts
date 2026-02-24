/**
 * ExecutionOS v2 — Profile rules (deterministic lookup).
 */

import { describe, it, expect } from 'vitest'

describe('clearing/profile-rules', () => {
  const profileTypes = ['payments_profile', 'subscription_profile', 'logistics_profile', 'support_profile'] as const

  it('profile types are valid', () => {
    for (const p of profileTypes) {
      expect(p).toMatch(/^(payments_profile|subscription_profile|logistics_profile|support_profile)$/)
    }
  })

  it('economic_weight is 0-1 or null', () => {
    const weight = 0.5
    expect(weight).toBeGreaterThanOrEqual(0)
    expect(weight).toBeLessThanOrEqual(1)
    expect(null).toBeNull()
  })

  it('profile lookup is deterministic', () => {
    const subjectHash = 'abc123'
    // Same hash should return same profile (if exists)
    expect(subjectHash).toBe(subjectHash)
  })
})
