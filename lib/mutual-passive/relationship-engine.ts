/**
 * RELATIONSHIP ENGINE — MPNL
 * 
 * Manages counterparty relationship state and promotion rules.
 * Write-side only (updates relationship records).
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export type TrustMode = 'none' | 'provisional' | 'mutual_passive'

export interface CounterpartyRelationship {
  id: string
  org_a_id: string
  org_b_fingerprint: string
  shared_irreversible_count: number
  shared_conflict_resolutions: number
  contradiction_rate: number
  last_shared_event_at: string | null
  trust_window_until: string | null
  trust_mode: TrustMode
  created_at: string
  updated_at: string
}

/**
 * Get or create counterparty relationship.
 */
export async function getOrCreateRelationship(
  supabase: SupabaseClient,
  orgAId: string,
  orgBFingerprint: string
): Promise<CounterpartyRelationship> {
  // Try to get existing
  const { data: existing } = await supabase
    .from('counterparty_relationships')
    .select('*')
    .eq('org_a_id', orgAId)
    .eq('org_b_fingerprint', orgBFingerprint)
    .maybeSingle()

  if (existing) {
    return existing as CounterpartyRelationship
  }

  // Create new
  const { data: created, error } = await supabase
    .from('counterparty_relationships')
    .insert({
      org_a_id: orgAId,
      org_b_fingerprint: orgBFingerprint,
      shared_irreversible_count: 0,
      shared_conflict_resolutions: 0,
      contradiction_rate: 0,
      trust_mode: 'none',
    })
    .select()
    .single()

  if (error) {
    throw new Error(`Failed to create relationship: ${error.message}`)
  }

  return created as CounterpartyRelationship
}

/**
 * Record shared irreversible settlement.
 */
export async function recordSharedIrreversibleSettlement(
  supabase: SupabaseClient,
  params: {
    orgAId: string
    orgBFingerprint: string
    settlementId: string
    occurredAt: string
  }
): Promise<void> {
  const relationship = await getOrCreateRelationship(supabase, params.orgAId, params.orgBFingerprint)

  await supabase
    .from('counterparty_relationships')
    .update({
      shared_irreversible_count: relationship.shared_irreversible_count + 1,
      last_shared_event_at: params.occurredAt,
      updated_at: new Date().toISOString(),
    })
    .eq('id', relationship.id)
}

/**
 * Record conflict resolution if applicable.
 */
export async function recordConflictResolutionIfApplicable(
  supabase: SupabaseClient,
  params: {
    orgAId: string
    orgBFingerprint: string
    settlementId: string
  }
): Promise<void> {
  // Check if this settlement resolved a conflict
  const { data: settlement } = await supabase
    .from('settlement_records')
    .select('id, settlement_status, finality_level, canonical')
    .eq('id', params.settlementId)
    .single()

  if (!settlement) {
    return
  }

  // Consider it a conflict resolution if:
  // - Settlement is finalized (status = 'settled')
  // - Finality is firm or irreversible
  // - Canonical
  // - Previous state was conflict (would need to check history, but for now assume if settlement exists it resolved something)
  const isConflictResolution =
    settlement.settlement_status === 'settled' &&
    (settlement.finality_level === 'firm' || settlement.finality_level === 'irreversible') &&
    settlement.canonical === true

  if (!isConflictResolution) {
    return
  }

  const relationship = await getOrCreateRelationship(supabase, params.orgAId, params.orgBFingerprint)

  await supabase
    .from('counterparty_relationships')
    .update({
      shared_conflict_resolutions: relationship.shared_conflict_resolutions + 1,
      updated_at: new Date().toISOString(),
    })
    .eq('id', relationship.id)
}

/**
 * Recompute contradiction rate for relationship.
 * Uses bounded window (default 90 days).
 */
export async function recomputeContradictionRate(
  supabase: SupabaseClient,
  params: {
    orgAId: string
    orgBFingerprint: string
    windowDays?: number
  }
): Promise<number> {
  const windowDays = params.windowDays || 90
  const windowStart = new Date()
  windowStart.setDate(windowStart.getDate() - windowDays)

  const relationship = await getOrCreateRelationship(supabase, params.orgAId, params.orgBFingerprint)

  // Get irreversible count in window
  const { data: irreversibleEvents } = await supabase
    .from('execution_events')
    .select('execution_event_id')
    .eq('organization_id', params.orgAId)
    .eq('finality_level', 'irreversible')
    .eq('canonical', true)
    .gte('event_timestamp', windowStart.toISOString())

  const irreversibleCount = irreversibleEvents?.length || 0

  // Get conflict count in window
  // Conflicts are detected via:
  // 1. OperationalState.state === "conflict"
  // 2. Violations with reason_code containing "CONTRADICTION" or "conflict"
  // 3. Settlement records that resolved conflicts
  const { data: conflictViolations } = await supabase
    .from('operational_violations')
    .select('id')
    .eq('organization_id', params.orgAId)
    .or('violation_reason.ilike.%contradiction%,violation_reason.ilike.%conflict%')
    .gte('created_at', windowStart.toISOString())

  const conflictCount = conflictViolations?.length || 0

  // Compute rate (avoid divide by zero)
  const contradictionRate = irreversibleCount > 0 ? conflictCount / irreversibleCount : 0

  // Update relationship
  await supabase
    .from('counterparty_relationships')
    .update({
      contradiction_rate: contradictionRate,
      updated_at: new Date().toISOString(),
    })
    .eq('id', relationship.id)

  return contradictionRate
}

/**
 * Apply promotion rules based on relationship state.
 */
export async function applyPromotionRules(
  supabase: SupabaseClient,
  params: {
    orgAId: string
    orgBFingerprint: string
  }
): Promise<void> {
  // Check guardian mode (do not promote if degraded)
  const { data: guardianState } = await supabase
    .from('system_protocol_state')
    .select('mode')
    .limit(1)
    .maybeSingle()

  const guardianMode = (guardianState?.mode as string) || 'normal'
  const isGuardianDegraded =
    guardianMode === 'degraded' || guardianMode === 'unsafe' || guardianMode === 'halted'

  if (isGuardianDegraded) {
    // Do not promote, and disable any existing trust windows
    await supabase
      .from('counterparty_relationships')
      .update({
        trust_mode: 'none',
        trust_window_until: null,
        updated_at: new Date().toISOString(),
      })
      .eq('org_a_id', params.orgAId)
      .eq('org_b_fingerprint', params.orgBFingerprint)
    return
  }

  const relationship = await getOrCreateRelationship(supabase, params.orgAId, params.orgBFingerprint)

  let newTrustMode: TrustMode = relationship.trust_mode
  let newTrustWindowUntil: string | null = relationship.trust_window_until

  // Promotion rules
  if (relationship.trust_mode === 'none' && relationship.shared_irreversible_count >= 5) {
    newTrustMode = 'provisional'
  }

  if (
    relationship.trust_mode === 'provisional' &&
    relationship.shared_irreversible_count >= 12 &&
    relationship.contradiction_rate < 0.02
  ) {
    newTrustMode = 'mutual_passive'
    // Set trust window to 7 days from now
    const windowEnd = new Date()
    windowEnd.setDate(windowEnd.getDate() + 7)
    newTrustWindowUntil = windowEnd.toISOString()
  }

  // Update if changed
  if (newTrustMode !== relationship.trust_mode || newTrustWindowUntil !== relationship.trust_window_until) {
    await supabase
      .from('counterparty_relationships')
      .update({
        trust_mode: newTrustMode,
        trust_window_until: newTrustWindowUntil,
        updated_at: new Date().toISOString(),
      })
      .eq('id', relationship.id)
  }
}
