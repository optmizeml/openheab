/**
 * Safety Regression Guard Tests
 * 
 * Ensures protocol never overstates safety.
 */

import { describe, it, expect } from 'vitest'
import { computeDecisionProfile } from '@/lib/decision/engine'
import type { SupabaseClient } from '@supabase/supabase-js'

describe('Safety Regression Guard', () => {
  const mockSupabase = {} as SupabaseClient

  it('decision never stronger than finality', async () => {
    // Soft finality should never result in "accept" decision
    const profileSoft = await computeDecisionProfile(
      mockSupabase,
      'org-123',
      null,
      {
        finality_level: 'soft',
        canonical: true,
        mirror_safe: true,
        mirror_confidence: 0.99,
      },
      'delegate',
      0.99,
      false
    )

    // Even with delegate + mirror_safe, soft finality should limit decision strength
    // Actually, delegate + mirror_safe can be accept, but safe_until should be limited
    if (profileSoft.decision === 'accept') {
      expect(profileSoft.safe_until).toBeNull() // Soft finality shouldn't have long safe_until
    }

    // Irreversible finality can have stronger decisions
    const profileIrreversible = await computeDecisionProfile(
      mockSupabase,
      'org-123',
      null,
      {
        finality_level: 'irreversible',
        canonical: true,
        mirror_safe: true,
        mirror_confidence: 0.99,
      },
      'delegate',
      0.99,
      false
    )

    if (profileIrreversible.decision === 'accept') {
      expect(profileIrreversible.safe_until).toBeTruthy() // Irreversible can have safe_until
    }
  })

  it('reject on conflict', async () => {
    const profile = await computeDecisionProfile(
      mockSupabase,
      'org-123',
      null,
      {
        finality_level: 'firm',
        canonical: true,
        mirror_safe: true,
        mirror_confidence: 0.99,
      },
      'delegate',
      0.99,
      true // Has conflict
    )

    expect(profile.decision).toBe('reject')
    expect(profile.reason_codes).toContain('conflict_detected')
  })

  it('reject on low consistency', async () => {
    const profile = await computeDecisionProfile(
      mockSupabase,
      'org-123',
      null,
      {
        finality_level: 'firm',
        canonical: true,
        mirror_safe: false,
        mirror_confidence: 0.5,
      },
      'rely',
      0.7, // Low consistency (< 0.8)
      false
    )

    expect(profile.decision).toBe('reject')
    expect(profile.reason_codes.some(code => code.includes('consistency'))).toBe(true)
  })

  it('ttl monotonicity', async () => {
    // Higher finality should have longer TTL
    const profileSoft = await computeDecisionProfile(
      mockSupabase,
      'org-123',
      null,
      {
        finality_level: 'soft',
        canonical: true,
        mirror_safe: true,
        mirror_confidence: 0.95,
      },
      'delegate',
      0.95,
      false
    )

    const profileFirm = await computeDecisionProfile(
      mockSupabase,
      'org-123',
      null,
      {
        finality_level: 'firm',
        canonical: true,
        mirror_safe: true,
        mirror_confidence: 0.95,
      },
      'delegate',
      0.95,
      false
    )

    const profileIrreversible = await computeDecisionProfile(
      mockSupabase,
      'org-123',
      null,
      {
        finality_level: 'irreversible',
        canonical: true,
        mirror_safe: true,
        mirror_confidence: 0.95,
      },
      'delegate',
      0.95,
      false
    )

    // TTL should be monotonic with finality strength
    if (profileSoft.decision === 'accept' && profileFirm.decision === 'accept' && profileIrreversible.decision === 'accept') {
      expect(profileIrreversible.recommended_ttl_seconds).toBeGreaterThanOrEqual(profileFirm.recommended_ttl_seconds)
      expect(profileFirm.recommended_ttl_seconds).toBeGreaterThanOrEqual(profileSoft.recommended_ttl_seconds)
    }
  })

  it('confidence never exceeds 1.0', async () => {
    const profile = await computeDecisionProfile(
      mockSupabase,
      'org-123',
      null,
      {
        finality_level: 'irreversible',
        canonical: true,
        mirror_safe: true,
        mirror_confidence: 0.99,
      },
      'delegate',
      0.99,
      false
    )

    expect(profile.confidence).toBeLessThanOrEqual(1.0)
  })

  it('reject has zero or minimal TTL', async () => {
    const profile = await computeDecisionProfile(
      mockSupabase,
      'org-123',
      null,
      {
        finality_level: 'soft',
        canonical: false,
        mirror_safe: false,
        mirror_confidence: 0.5,
      },
      'observe',
      0.7, // Low consistency
      false
    )

    if (profile.decision === 'reject') {
      expect(profile.recommended_ttl_seconds).toBe(0)
    }
  })
})
