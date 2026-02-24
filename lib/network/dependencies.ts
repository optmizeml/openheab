/**
 * List operational dependencies for org (used by dashboard and API).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { computeNetworkStrength } from './edge-engine'
import { getCounterpartyBenefit } from '@/lib/mutual-passive/benefit-engine'

export interface DependencyRow {
  counterparty: string
  strength: string
  last_seen: string
  recent_events: number
  manual_work_avoided_estimate: number | null
}

export async function listDependencies(
  supabase: SupabaseClient,
  organizationId: string
): Promise<DependencyRow[]> {
  const { data: edges } = await supabase
    .from('network_edges')
    .select('org_b_fingerprint, last_seen_at, irreversible_count, reliance_count, must_rely_count, conflict_count')
    .eq('org_a_id', organizationId)
    .order('last_seen_at', { ascending: false })

  const out: DependencyRow[] = []
  for (const edge of edges || []) {
    const e = edge as any
    const strength = computeNetworkStrength({
      irreversible_count: e.irreversible_count ?? 0,
      reliance_count: e.reliance_count ?? 0,
      must_rely_count: e.must_rely_count ?? 0,
    })
    let manual_work_avoided_estimate: number | null = null
    try {
      const benefit = await getCounterpartyBenefit(supabase, {
        orgAId: organizationId,
        orgBFingerprint: e.org_b_fingerprint,
        windowDays: 30,
        preferRollup: true,
      })
      manual_work_avoided_estimate = benefit?.estimatedManualChecksAvoided ?? null
    } catch {
      // best-effort
    }
    out.push({
      counterparty: e.org_b_fingerprint,
      strength,
      last_seen: e.last_seen_at,
      recent_events: (e.irreversible_count ?? 0) + (e.reliance_count ?? 0),
      manual_work_avoided_estimate,
    })
  }
  return out
}
