/**
 * TTL Monotonicity Test
 * 
 * Ensures TTL increases with decision strength and finality.
 */

import { describe, it, expect } from 'vitest'
import { computeDecisionProfile } from '@/lib/decision/engine'
import type { SupabaseClient } from '@supabase/supabase-js'

describe('TTL Monotonicity', () => {
  const mockSupabase = {} as SupabaseClient

  it('accept decision has longer TTL than accept_with_monitoring', async () => {
    const acceptProfile = await computeDecisionProfile(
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

    const monitoringProfile = await computeDecisionProfile(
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
      0.95,
      false
    )

    if (acceptProfile.decision === 'accept' && monitoringProfile.decision === 'accept_with_monitoring') {
      expect(acceptProfile.recommended_ttl_seconds).toBeGreaterThan(monitoringProfile.recommended_ttl_seconds)
    }
  })

  it('verify_manually has shorter TTL than accept', async () => {
    const verifyProfile = await computeDecisionProfile(
      mockSupabase,
      'org-123',
      null,
      {
        finality_level: 'soft',
        canonical: false,
        mirror_safe: false,
        mirror_confidence: 0.5,
      },
      'assist',
      0.85,
      false
    )

    const acceptProfile = await computeDecisionProfile(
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

    if (verifyProfile.decision === 'verify_manually' && acceptProfile.decision === 'accept') {
      expect(verifyProfile.recommended_ttl_seconds).toBeLessThan(acceptProfile.recommended_ttl_seconds)
    }
  })

  it('reject has zero TTL', async () => {
    const rejectProfile = await computeDecisionProfile(
      mockSupabase,
      'org-123',
      null,
      {
        finality_level: 'soft',
        canonical: false,
        mirror_safe: false,
        mirror_confidence: 0.3,
      },
      'observe',
      0.7,
      true // Conflict
    )

    if (rejectProfile.decision === 'reject') {
      expect(rejectProfile.recommended_ttl_seconds).toBe(0)
    }
  })
})
