/**
 * Collapse candidates: subjects where local workflows likely redundant.
 * Derived from repeated repairs + irreversible outcomes + no conflicts.
 * INTERNAL_UI only; does not auto-change behavior.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { computeNetworkStrength } from './edge-engine'

export interface CollapseCandidate {
  subject_fingerprint: string
  subject_type: string
  counterparty: string
  strength: string
  irreversible_count: number
  conflict_count: number
}

/**
 * Return subjects where dependency strength >= dependent and no conflicts.
 */
export async function listCollapseCandidates(
  supabase: SupabaseClient,
  organizationId: string
): Promise<CollapseCandidate[]> {
  const { data: edges } = await supabase
    .from('network_edges')
    .select('org_b_fingerprint, irreversible_count, reliance_count, must_rely_count, conflict_count')
    .eq('org_a_id', organizationId)

  const out: CollapseCandidate[] = []
  for (const edge of edges || []) {
    const e = edge as any
    const strength = computeNetworkStrength({
      irreversible_count: e.irreversible_count ?? 0,
      reliance_count: e.reliance_count ?? 0,
      must_rely_count: e.must_rely_count ?? 0,
    })
    if (strength !== 'dependent' && strength !== 'critical') continue
    if ((e.conflict_count ?? 0) > 0) continue

    const { data: encounters } = await supabase
      .from('counterparty_encounters')
      .select('execution_event_id')
      .eq('organization_id', organizationId)
      .eq('counterparty_fingerprint', e.org_b_fingerprint)
      .limit(100)

    const eventIds = (encounters || []).map((x: any) => x.execution_event_id).filter(Boolean)
    if (eventIds.length === 0) continue

    const { data: events } = await supabase
      .from('execution_events')
      .select('subject_fingerprint, subject_type')
      .in('execution_event_id', eventIds)

    const seen = new Set<string>()
    for (const ev of events || []) {
      const sub = (ev as any).subject_fingerprint
      if (!sub || seen.has(sub)) continue
      seen.add(sub)
      out.push({
        subject_fingerprint: sub,
        subject_type: (ev as any).subject_type ?? 'unknown',
        counterparty: e.org_b_fingerprint,
        strength,
        irreversible_count: e.irreversible_count ?? 0,
        conflict_count: e.conflict_count ?? 0,
      })
    }
  }
  return out.slice(0, 50)
}
