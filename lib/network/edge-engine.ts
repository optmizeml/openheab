/**
 * COUNTERPARTY NETWORK GRAPH — Persistent edges from protocol events only.
 * Never store emails; domain fingerprint only.
 */

import { createClient } from '@/lib/supabase/server'

export type NetworkStrength = 'weak' | 'active' | 'dependent' | 'critical'

export interface NetworkEdge {
  id: string
  org_a_id: string
  org_b_fingerprint: string
  first_seen_at: string
  last_seen_at: string
  irreversible_count: number
  reliance_count: number
  must_rely_count: number
  conflict_count: number
  last_event_execution_id: string | null
}

/**
 * Strength rules:
 * weak: <3 irreversible
 * active: >=3 irreversible
 * dependent: >=8 irreversible AND reliance>0
 * critical: >=20 irreversible OR must_rely>=3
 */
export function computeNetworkStrength(edge: {
  irreversible_count: number
  reliance_count: number
  must_rely_count: number
}): NetworkStrength {
  const { irreversible_count, reliance_count, must_rely_count } = edge
  if (irreversible_count >= 20 || must_rely_count >= 3) return 'critical'
  if (irreversible_count >= 8 && reliance_count > 0) return 'dependent'
  if (irreversible_count >= 3) return 'active'
  return 'weak'
}

/**
 * Update edge whenever canonical event references external counterparty.
 * Call from verification view, receipt verify, proof propagation, sidecar encounter.
 */
export async function recordCounterpartyInteraction(
  orgId: string,
  fingerprint: string,
  event: {
    execution_event_id: string
    finality_level?: string
    reliance_level?: string
    event_type?: string
  }
): Promise<void> {
  if (!fingerprint || fingerprint.length > 500) return
  const supabase = await createClient()
  const isIrreversible = event.finality_level === 'irreversible'
  const hasReliance = event.reliance_level && event.reliance_level !== 'advisory'
  const isMustRely = event.reliance_level === 'must_rely'
  const isConflict =
    (event.event_type ?? '').includes('conflict') || (event.event_type ?? '').includes('dispute')

  const { data: existing } = await supabase
    .from('network_edges')
    .select('id, first_seen_at, irreversible_count, reliance_count, must_rely_count, conflict_count')
    .eq('org_a_id', orgId)
    .eq('org_b_fingerprint', fingerprint)
    .single()

  const now = new Date().toISOString()
  if (existing) {
    const row = existing as any
    await supabase
      .from('network_edges')
      .update({
        last_seen_at: now,
        irreversible_count: (row.irreversible_count ?? 0) + (isIrreversible ? 1 : 0),
        reliance_count: (row.reliance_count ?? 0) + (hasReliance ? 1 : 0),
        must_rely_count: (row.must_rely_count ?? 0) + (isMustRely ? 1 : 0),
        conflict_count: (row.conflict_count ?? 0) + (isConflict ? 1 : 0),
        last_event_execution_id: event.execution_event_id,
        updated_at: now,
      })
      .eq('id', row.id)
  } else {
    await supabase.from('network_edges').insert({
      org_a_id: orgId,
      org_b_fingerprint: fingerprint,
      first_seen_at: now,
      last_seen_at: now,
      irreversible_count: isIrreversible ? 1 : 0,
      reliance_count: hasReliance ? 1 : 0,
      must_rely_count: isMustRely ? 1 : 0,
      conflict_count: isConflict ? 1 : 0,
      last_event_execution_id: event.execution_event_id,
      updated_at: now,
    })
  }
}
