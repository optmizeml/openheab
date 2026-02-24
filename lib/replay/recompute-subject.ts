/**
 * ExecutionOS v2.3 — Replay engine. Recompute derived views only; never mutate past events.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { getSubjectDrift } from '@/lib/clearing/drift-detection'
import { getRelianceForSubject } from '@/lib/reliance/engine'
import { getCausalChainHash } from '@/lib/clearing/causal-hash'
import {
  determineOutcomePolicy,
  computePolicyHash,
  type OutcomePolicyContext,
} from '@/lib/policy/outcome-policy'

export interface RecomputedState {
  subject_hash: string
  drift_status: string
  reliance_level: string
  policy: string
  causal_hash: string
  policy_hash: string
}

/**
 * Recompute derived state for a subject from causal_events. Deterministic.
 */
export async function recomputeSubjectState(
  supabase: SupabaseClient,
  subjectHash: string
): Promise<RecomputedState> {
  const reliance = await getRelianceForSubject(supabase, subjectHash)
  const reliance_level = reliance?.reliance_level ?? 'verify'
  const drift_status = await getSubjectDrift(supabase, subjectHash, reliance_level)

  const { data: subjectRow } = await supabase
    .from('cross_org_subjects')
    .select('coordination_level')
    .eq('subject_hash', subjectHash)
    .maybeSingle()
  const coordination_level = (subjectRow?.coordination_level ?? 'isolated') as OutcomePolicyContext['coordination_level']

  const { data: roleRows } = await supabase
    .from('subject_role_memory')
    .select('org_id_hash, role')
    .eq('subject_hash', subjectHash)
  const roleRowsList = (roleRows ?? []) as Array<{ org_id_hash: string; role: string | null }>
  const localRole = roleRowsList[0]?.role ?? 'observer'
  const role = (localRole === 'executor' || localRole === 'confirmer' || localRole === 'observer' ? localRole : 'observer') as OutcomePolicyContext['role']

  const { data: events } = await supabase
    .from('causal_events')
    .select('execution_event_id')
    .eq('subject_hash', subjectHash)
    .order('finalized_at', { ascending: false })
    .limit(1)
  const executionEventId = events?.[0]?.execution_event_id ?? ''
  const causal_hash = executionEventId ? await getCausalChainHash(supabase, executionEventId) : ''

  const { data: links } = await supabase
    .from('causal_links')
    .select('id')
    .eq('subject_hash', subjectHash)
  const causal_depth = links?.length ?? 0

  const policy = determineOutcomePolicy({
    drift_status: drift_status as OutcomePolicyContext['drift_status'],
    reliance_level: reliance_level as OutcomePolicyContext['reliance_level'],
    coordination_level,
    role,
    causal_depth,
    conflict_recent: reliance?.conflict_recent ?? false,
    canonical: true,
  })

  const policyHash = computePolicyHash(subjectHash, drift_status, reliance_level, coordination_level, role, true, causal_hash)

  return {
    subject_hash: subjectHash,
    drift_status,
    reliance_level,
    policy,
    causal_hash,
    policy_hash: policyHash,
  }
}
