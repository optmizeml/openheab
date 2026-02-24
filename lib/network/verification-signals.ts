/**
 * Verification page signals: fast verify, passive adoption footer, timing stable.
 * Phase 17, 18, 20.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { fastVerifyLookup, storeCanonicalHash } from './shared-cache'
import { computeNetworkStrength } from './edge-engine'
import { listReliability } from './temporal-accuracy'

export interface VerificationSignals {
  fastVerified: boolean
  showPassiveAdoptionFooter: boolean
  enrollmentPackUrl: string | null
  timingStable: boolean
}

/**
 * Compute signals for verification page. Call with event and optional counterparty.
 */
export async function getVerificationSignals(
  supabase: SupabaseClient,
  params: {
    organizationId: string
    executionEventId: string
    subjectFingerprint: string
    eventHash: string
    counterpartyFingerprint: string | null
  }
): Promise<VerificationSignals> {
  const { organizationId, subjectFingerprint, eventHash, counterpartyFingerprint } = params
  const canonicalStateHash = eventHash
  const fastLookup = await fastVerifyLookup({ subjectFingerprint, canonicalStateHash })
  const fastVerified = fastLookup.hit

  let showPassiveAdoptionFooter = false
  let enrollmentPackUrl: string | null = null
  if (counterpartyFingerprint) {
    const { data: edge } = await supabase
      .from('network_edges')
      .select('irreversible_count, reliance_count, must_rely_count')
      .eq('org_a_id', organizationId)
      .eq('org_b_fingerprint', counterpartyFingerprint)
      .single()
    if (edge) {
      const strength = computeNetworkStrength({
        irreversible_count: (edge as any).irreversible_count ?? 0,
        reliance_count: (edge as any).reliance_count ?? 0,
        must_rely_count: (edge as any).must_rely_count ?? 0,
      })
      const isActiveOrStronger =
        strength === 'active' || strength === 'dependent' || strength === 'critical'
      if (isActiveOrStronger) {
        const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString()
        const { data: encounters } = await supabase
          .from('counterparty_encounters')
          .select('execution_event_id')
          .eq('organization_id', organizationId)
          .eq('counterparty_fingerprint', counterpartyFingerprint)
          .eq('encounter_type', 'verification_page')
          .gte('last_seen_at', since)
        const eventIds = (encounters || []).map((e: any) => e.execution_event_id).filter(Boolean)
        const uniqueEventIds = [...new Set(eventIds)]
        if (uniqueEventIds.length > 5) {
          const { data: evs } = await supabase
            .from('execution_events')
            .select('execution_event_id')
            .in('execution_event_id', uniqueEventIds)
            .eq('finality_level', 'irreversible')
          if ((evs?.length ?? 0) > 5) {
            showPassiveAdoptionFooter = true
            const base = process.env.NEXT_PUBLIC_APP_URL ?? ''
            enrollmentPackUrl = `${base}/api/enrollment/pack?fingerprint=${encodeURIComponent(counterpartyFingerprint)}&org=${organizationId}`
          }
        }
      }
    }
  }

  let timingStable = false
  if (counterpartyFingerprint) {
    const reliability = await listReliability(supabase, organizationId)
    const row = reliability.find((r) => r.counterparty === counterpartyFingerprint)
    if (row && row.accuracy > 0.97) timingStable = true
  }

  return {
    fastVerified,
    showPassiveAdoptionFooter,
    enrollmentPackUrl,
    timingStable,
  }
}

/**
 * Store canonical hash after verification (so next time fastVerifyLookup hits).
 */
export async function recordVerifiedState(params: {
  subjectFingerprint: string
  canonicalStateHash: string
  orgScope?: string | null
}): Promise<void> {
  await storeCanonicalHash(params)
}
