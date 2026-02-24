/**
 * COUNTERPARTY ENCOUNTER TRACKING
 * 
 * Tracks when external companies encounter ExecutionOS proofs.
 * Domain-level fingerprinting only (no PII).
 */

import { createClient } from '@/lib/supabase/server'
import { createHash } from 'crypto'

export type EncounterType = 'verification_page' | 'receipt_verified' | 'proof_propagated'

/**
 * Derive counterparty fingerprint from various sources.
 * Domain-level only, no PII.
 */
export function deriveCounterpartyFingerprint(params: {
  emailDomain?: string
  referrerDomain?: string
  adapterSystemAccountId?: string
}): string {
  // Priority 1: Verified email domain from linked_records
  if (params.emailDomain) {
    return `email_domain:${normalizeDomain(params.emailDomain)}`
  }

  // Priority 2: HTTP referrer domain
  if (params.referrerDomain) {
    return `referrer:${normalizeDomain(params.referrerDomain)}`
  }

  // Priority 3: Adapter system external account id
  if (params.adapterSystemAccountId) {
    // Hash to prevent PII leakage
    return `adapter:${createHash('sha256').update(params.adapterSystemAccountId).digest('hex').slice(0, 16)}`
  }

  throw new Error('Cannot derive counterparty fingerprint: no source provided')
}

/**
 * Normalize domain (remove www, lowercase).
 */
function normalizeDomain(domain: string): string {
  return domain.toLowerCase().replace(/^www\./, '').trim()
}

/**
 * Record counterparty encounter.
 */
export async function recordCounterpartyEncounter(params: {
  organizationId: string
  counterpartyFingerprint: string
  executionEventId: string
  encounterType: EncounterType
}): Promise<void> {
  const supabase = await createClient()

  const { data: event } = await supabase
    .from('execution_events')
    .select('finality_level, event_type, reliance_level')
    .eq('execution_event_id', params.executionEventId)
    .single()

  if (!event) {
    return // Event not found, skip tracking
  }

  const ev = event as { finality_level?: string; event_type?: string; reliance_level?: string }
  const isIrreversible = ev.finality_level === 'irreversible'
  const isConflict =
    (ev.event_type ?? '').includes('conflict') || (ev.event_type ?? '').includes('dispute')

  try {
    const { recordCounterpartyInteraction } = await import('@/lib/network/edge-engine')
    await recordCounterpartyInteraction(params.organizationId, params.counterpartyFingerprint, {
      execution_event_id: params.executionEventId,
      finality_level: ev.finality_level,
      reliance_level: ev.reliance_level,
      event_type: ev.event_type,
    })
    if (isIrreversible || isConflict) {
      const { updateBehaviorMode } = await import('@/lib/network/behavior-modes')
      const mode = await updateBehaviorMode(supabase, params.organizationId, params.counterpartyFingerprint)
      if (isIrreversible) {
        const { updateHandshake } = await import('@/lib/network/handshakes')
        const { data: edge } = await supabase
          .from('network_edges')
          .select('irreversible_count')
          .eq('org_a_id', params.organizationId)
          .eq('org_b_fingerprint', params.counterpartyFingerprint)
          .single()
        const irr = (edge as any)?.irreversible_count ?? 0
        await updateHandshake(supabase, {
          orgId: params.organizationId,
          counterpartyFingerprint: params.counterpartyFingerprint,
          irreversibleCount: irr,
          behaviorMode: mode,
          lastConfirmedExecutionEvent: params.executionEventId,
        })
      }
    }
  } catch {
    // Best-effort
  }

  // Check if encounter already exists
  const { data: existing } = await supabase
    .from('counterparty_encounters')
    .select('id, encounter_count, irreversible_count, conflict_count')
    .eq('organization_id', params.organizationId)
    .eq('counterparty_fingerprint', params.counterpartyFingerprint)
    .eq('execution_event_id', params.executionEventId)
    .eq('encounter_type', params.encounterType)
    .maybeSingle()

  if (existing) {
    await supabase
      .from('counterparty_encounters')
      .update({
        encounter_count: (existing.encounter_count || 0) + 1,
        irreversible_count: isIrreversible
          ? (existing.irreversible_count || 0) + 1
          : existing.irreversible_count,
        conflict_count: isConflict
          ? (existing.conflict_count || 0) + 1
          : existing.conflict_count,
        last_seen_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
  } else {
    await supabase.from('counterparty_encounters').insert({
      organization_id: params.organizationId,
      counterparty_fingerprint: params.counterpartyFingerprint,
      execution_event_id: params.executionEventId,
      encounter_type: params.encounterType,
      first_seen_at: new Date().toISOString(),
      last_seen_at: new Date().toISOString(),
      encounter_count: 1,
      irreversible_count: isIrreversible ? 1 : 0,
      conflict_count: isConflict ? 1 : 0,
    })
  }
}
