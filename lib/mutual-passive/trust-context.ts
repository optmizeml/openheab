/**
 * TRUST CONTEXT — MPNL
 * 
 * Provides trust context for read-side view mapping.
 * Read-only queries.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { TrustMode } from './relationship-engine'

export interface MutualPassiveTrustContext {
  trustMode: TrustMode
  trustWindowUntil: string | null
  isActive: boolean
}

/**
 * Get mutual passive trust context for counterparty pair.
 */
export async function getMutualPassiveTrustContext(
  supabase: SupabaseClient,
  orgAId: string,
  orgBFingerprint: string
): Promise<MutualPassiveTrustContext> {
  const { data: relationship } = await supabase
    .from('counterparty_relationships')
    .select('trust_mode, trust_window_until')
    .eq('org_a_id', orgAId)
    .eq('org_b_fingerprint', orgBFingerprint)
    .maybeSingle()

  if (!relationship) {
    return {
      trustMode: 'none',
      trustWindowUntil: null,
      isActive: false,
    }
  }

  const trustMode = (relationship.trust_mode as TrustMode) || 'none'
  const trustWindowUntil = relationship.trust_window_until || null

  // Check if active
  const isActive =
    trustMode === 'mutual_passive' &&
    trustWindowUntil !== null &&
    new Date(trustWindowUntil) > new Date()

  // Safety check: if guardian is degraded, trust is inactive
  if (isActive) {
    try {
      const { data: guardianState } = await supabase
        .from('system_protocol_state')
        .select('mode')
        .limit(1)
        .maybeSingle()

      const guardianMode = (guardianState?.mode as string) || 'normal'
      if (guardianMode === 'degraded' || guardianMode === 'unsafe' || guardianMode === 'halted') {
        return {
          trustMode,
          trustWindowUntil,
          isActive: false, // Override to inactive
        }
      }

      // Also check for recent conflicts or counterfactual executions (best-effort)
      try {
        const safety = await import('./safety')
        await safety.checkConflictsAndDisableIfNeeded(supabase, orgAId, orgBFingerprint)
        await safety.checkCounterfactualAndDisableIfNeeded(supabase, orgAId, orgBFingerprint)
      } catch {
        // Safety checks failed, continue
      }

      // Re-check after safety checks
      const { data: updatedRelationship } = await supabase
        .from('counterparty_relationships')
        .select('trust_mode, trust_window_until')
        .eq('org_a_id', orgAId)
        .eq('org_b_fingerprint', orgBFingerprint)
        .maybeSingle()

      if (updatedRelationship) {
        const updatedTrustMode = (updatedRelationship.trust_mode as TrustMode) || 'none'
        const updatedTrustWindowUntil = updatedRelationship.trust_window_until || null
        const updatedIsActive =
          updatedTrustMode === 'mutual_passive' &&
          updatedTrustWindowUntil !== null &&
          new Date(updatedTrustWindowUntil) > new Date()

        return {
          trustMode: updatedTrustMode,
          trustWindowUntil: updatedTrustWindowUntil,
          isActive: updatedIsActive,
        }
      }
    } catch {
      // Safety checks failed, assume inactive
      return {
        trustMode,
        trustWindowUntil,
        isActive: false,
      }
    }
  }

  return {
    trustMode,
    trustWindowUntil,
    isActive,
  }
}
