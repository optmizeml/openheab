/**
 * Reject on Conflict Test
 * 
 * Ensures conflicts always result in reject decision.
 */

import { describe, it, expect } from 'vitest'
import { computeDecisionProfile } from '@/lib/decision/engine'
import type { SupabaseClient } from '@supabase/supabase-js'

describe('Reject on Conflict', () => {
  const mockSupabase = {} as SupabaseClient

  it('rejects when conflict detected', async () => {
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
      'delegate', // Even with delegate mode
      0.99, // High consistency
      true // Has conflict
    )

    expect(profile.decision).toBe('reject')
    expect(profile.authority).toBe('none')
    expect(profile.reason_codes).toContain('conflict_detected')
    expect(profile.recommended_ttl_seconds).toBe(0)
  })

  it('rejects even with high confidence when conflict exists', async () => {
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
      true // Conflict overrides everything
    )

    expect(profile.decision).toBe('reject')
  })
})
