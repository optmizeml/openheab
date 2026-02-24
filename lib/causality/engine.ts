/**
 * CPG — Causal engine. Inserts causal_events on finalize; infers links via relation rules only.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { inferRelation } from './relation-rules'
import { computeSubjectHash, computeOrgIdHash } from '@/lib/coordination/subject-hash'

const TIME_WINDOW_MS = 24 * 60 * 60 * 1000
const DELAYED_THRESHOLD_MS = 60 * 60 * 1000

export interface CanonicalEventInput {
  execution_event_id: string
  subject_type: string
  subject_fingerprint: string
  event_type: string
  finalized_at: string
  canonical: boolean
  organization_id?: string
}

/**
 * When a canonical event finalizes: insert causal_events, then try to infer causal_links.
 */
export async function recordCausalEvent(
  supabase: SupabaseClient,
  event: CanonicalEventInput
): Promise<void> {
  const subjectHash = computeSubjectHash(event.subject_type, event.subject_fingerprint)
  const orgIdHash = event.organization_id ? computeOrgIdHash(event.organization_id) : null

  const { error: insertError } = await supabase.from('causal_events').upsert(
    {
      execution_event_id: event.execution_event_id,
      subject_hash: subjectHash,
      org_id_hash: orgIdHash,
      event_type: event.event_type,
      finalized_at: event.finalized_at,
      canonical: event.canonical,
    },
    { onConflict: 'execution_event_id', ignoreDuplicates: true }
  )
  if (!insertError) {
    await inferCausalLinks(supabase, event.execution_event_id, subjectHash, event.finalized_at, event.organization_id)
  }
}

async function inferCausalLinks(
  supabase: SupabaseClient,
  effectEventId: string,
  subjectHash: string,
  effectFinalizedAt: string,
  effectOrgId?: string
): Promise<void> {
  const since = new Date(new Date(effectFinalizedAt).getTime() - TIME_WINDOW_MS).toISOString()

  const { data: recent } = await supabase
    .from('causal_events')
    .select('execution_event_id, event_type, finalized_at, org_id_hash')
    .eq('subject_hash', subjectHash)
    .lt('finalized_at', effectFinalizedAt)
    .gte('finalized_at', since)
    .eq('canonical', true)
    .order('finalized_at', { ascending: false })
    .limit(50)

  const effectRow = await supabase
    .from('causal_events')
    .select('execution_event_id, event_type, finalized_at')
    .eq('execution_event_id', effectEventId)
    .single()
    .then((r) => r.data as { execution_event_id: string; event_type: string; finalized_at: string } | null)

  if (!effectRow || !recent?.length) return

  const effectOrgHash = effectOrgId ? computeOrgIdHash(effectOrgId) : null
  const candidates = (recent as Array<{ execution_event_id: string; event_type: string; finalized_at: string; org_id_hash: string | null }>).filter(
    (r) => r.execution_event_id !== effectEventId
  )

  let singleMatch: { cause_event_id: string; relation_type: string; confidence: number } | null = null
  for (const c of candidates) {
    const relationType = inferRelation(
      { execution_event_id: c.execution_event_id, event_type: c.event_type, finalized_at: c.finalized_at },
      { execution_event_id: effectRow.execution_event_id, event_type: effectRow.event_type, finalized_at: effectRow.finalized_at }
    )
    if (relationType) {
      if (singleMatch) {
        singleMatch = null
        break
      }
      const sameOrg = effectOrgHash && c.org_id_hash && effectOrgHash === c.org_id_hash
      const effectTime = new Date(effectFinalizedAt).getTime()
      const causeTime = new Date(c.finalized_at).getTime()
      const delayed = effectTime - causeTime > DELAYED_THRESHOLD_MS
      const confidence = sameOrg ? 1.0 : delayed ? 0.6 : 0.8
      singleMatch = { cause_event_id: c.execution_event_id, relation_type: relationType, confidence }
    }
  }

  if (!singleMatch) return

  try {
    await supabase.from('causal_links').upsert(
      {
        cause_event_id: singleMatch.cause_event_id,
        effect_event_id: effectEventId,
        subject_hash: subjectHash,
        relation_type: singleMatch.relation_type,
        confidence: singleMatch.confidence,
      },
      { onConflict: 'cause_event_id,effect_event_id', ignoreDuplicates: true }
    )
  } catch {
    // ignore duplicate or DB errors
  }
}

/**
 * Get causal chain for an event (upstream causes and downstream effects). Excludes invalidated links.
 */
export async function getCausalChain(
  supabase: SupabaseClient,
  executionEventId: string
): Promise<{
  upstream: Array<{ event_id: string; relation: string; caused_by: string }>
  event: { event_id: string } | null
  downstream: Array<{ event_id: string; relation: string; caused_by: string }>
}> {
  const { data: invalid } = await supabase.from('causal_link_invalidations').select('link_id')
  const invalidIds = new Set((invalid ?? []).map((r: { link_id: number }) => r.link_id))

  const { data: asEffect } = await supabase
    .from('causal_links')
    .select('id, cause_event_id, effect_event_id, relation_type, confidence')
    .eq('effect_event_id', executionEventId)
  const { data: asCause } = await supabase
    .from('causal_links')
    .select('id, cause_event_id, effect_event_id, relation_type, confidence')
    .eq('cause_event_id', executionEventId)

  const upstream = (asEffect ?? [])
    .filter((r: { id: number }) => !invalidIds.has(r.id))
    .map((r: { cause_event_id: string; relation_type: string; confidence: number }) => ({
      event_id: r.cause_event_id,
      relation: r.relation_type,
      caused_by: r.cause_event_id,
      confidence: r.confidence,
    }))

  const downstream = (asCause ?? [])
    .filter((r: { id: number }) => !invalidIds.has(r.id))
    .map((r: { effect_event_id: string; relation_type: string; confidence: number }) => ({
      event_id: r.effect_event_id,
      relation: r.relation_type,
      caused_by: executionEventId,
      confidence: r.confidence,
    }))

  return {
    upstream,
    event: { event_id: executionEventId },
    downstream,
  }
}

/**
 * Mark a causal link as invalid (e.g. conflict detected). Append-only; never delete.
 */
export async function invalidateCausalLink(
  supabase: SupabaseClient,
  linkId: number
): Promise<void> {
  try {
    await supabase.from('causal_link_invalidations').upsert({ link_id: linkId }, { onConflict: 'link_id' })
  } catch {
    // ignore
  }
}

/**
 * Invalidate all causal links that reference this event (conflict detected). Never delete.
 */
export async function invalidateCausalLinksForEvent(
  supabase: SupabaseClient,
  executionEventId: string
): Promise<void> {
  const { data: asEffect } = await supabase.from('causal_links').select('id').eq('effect_event_id', executionEventId)
  const { data: asCause } = await supabase.from('causal_links').select('id').eq('cause_event_id', executionEventId)
  const ids = [...(asEffect ?? []), ...(asCause ?? [])].map((r: { id: number }) => r.id)
  for (const id of ids) {
    await invalidateCausalLink(supabase, id)
  }
}
