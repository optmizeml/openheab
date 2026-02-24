/**
 * STANDARD INTERFACE LAYER — Canonical State Primitive
 * All APIs converge into one universal primitive: OperationalState
 * External systems subscribe to state primitives and mirror them.
 *
 * TRUTH SOURCE: canonical=true ONLY when execution_event_id exists AND finality >= firm
 * AND truth_source in ('settled','derived','authoritative'). synthetic is never canonical.
 */

import { createClient } from '@/lib/supabase/server'
import type { SettlementFinality } from '@/lib/ddl/behavior-headers'
import type { AuthorityStage } from '@/lib/ddl/behavior-headers'
import type { RelianceLevel } from '@/lib/reliance/reliance-engine'

/** Origin of state for truth semantics. synthetic cannot be canonical. */
export type TruthSource =
  | 'settled'      // From settlement_records
  | 'derived'     // From derived_states / state-engine
  | 'authoritative' // From authoritative_states + execution_events
  | 'expected'    // From expected_states (prediction)
  | 'observed'    // Observed from external system
  | 'synthetic'   // In-memory only; never canonical

export const CANONICAL_TRUTH_SOURCES: TruthSource[] = ['settled', 'derived', 'authoritative']

export function isCanonicalAllowed(truthSource: TruthSource, finality: SettlementFinality, hasExecutionEventId: boolean): boolean {
  if (truthSource === 'synthetic') return false
  if (!hasExecutionEventId) return false
  if (finality !== 'firm' && finality !== 'irreversible') return false
  return CANONICAL_TRUTH_SOURCES.includes(truthSource)
}

export interface OperationalState {
  subject: {
    type: string
    fingerprint: string
  }
  state: string // Current authoritative state value
  finality: SettlementFinality
  assumed: boolean // assumed_state
  reliance: RelianceLevel
  authority_stage: AuthorityStage
  effective_at: string // ISO timestamp
  proof: {
    execution_event_id?: string
    settlement_id?: string
    authoritative_state_id?: string
    hash_proof?: string
    chain_proof?: Record<string, unknown>
  }
  // Additional metadata
  confidence?: number
  origin?: string
  reliance_window_expires_at?: string | null
  execution_reference?: string
  // ORIGINATION CONTROL: Canonical status
  canonical: boolean // SECTION 2: true only when execution_event_id + finality>=firm + truth_source in settled/derived/authoritative
  /** Required: origin of state. synthetic => canonical=false always. */
  truth_source: TruthSource
  /** Phase 35: true when this state's proof fulfills a declared intent (same org + subject). */
  satisfies_intent?: boolean
  /** Phase 35: true when there is a pending intent for this org + subject (systems stop tracking own queues). */
  intent_pending?: boolean
}

/**
 * SECTION 1: Build OperationalState from authoritative state and related records.
 */
export async function buildOperationalState(params: {
  organizationId: string
  subjectType: string
  subjectFingerprint: string
}): Promise<OperationalState | null> {
  const supabase = await createClient()
  
  // Get authoritative state
  const { data: authState } = await supabase
    .from('authoritative_states')
    .select('*')
    .eq('organization_id', params.organizationId)
    .eq('subject_type', params.subjectType)
    .eq('subject_fingerprint', params.subjectFingerprint)
    .order('verified_at', { ascending: false })
    .limit(1)
    .single()
  
  if (!authState) return null
  
  // Get latest settlement
  const { data: settlement } = await supabase
    .from('settlement_records')
    .select('*')
    .or(`org_a_id.eq.${params.organizationId},org_b_id.eq.${params.organizationId}`)
    .eq('subject_type', params.subjectType)
    .eq('subject_fingerprint', params.subjectFingerprint)
    .eq('settlement_status', 'settled')
    .order('settled_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  
  // Get execution event
  let executionEvent: any = null
  if (settlement) {
    const { data: event } = await supabase
      .from('execution_events')
      .select('*')
      .eq('settlement_id', (settlement as any).id)
      .eq('organization_id', params.organizationId)
      .order('event_timestamp', { ascending: false })
      .limit(1)
      .maybeSingle()
    executionEvent = event
  }
  
  const finality = (settlement as any)?.finality_level ?? 'soft'
  const assumed = finality === 'irreversible'
  const reliance = (executionEvent as any)?.reliance_level ?? 'advisory'

  const truthSource: TruthSource = settlement ? 'settled' : executionEvent ? 'authoritative' : 'observed'
  const hasExecutionEventId = !!((executionEvent as any)?.execution_event_id)
  const canonical = isCanonicalAllowed(truthSource, finality, hasExecutionEventId)
  if (!CANONICAL_TRUTH_SOURCES.includes(truthSource) && canonical) {
    throw new Error(`[state-primitive] Illegal canonical=true for truth_source=${truthSource}`)
  }
  
  // Get authority stage
  const { computeAuthorityStage } = await import('@/lib/assumption/assumption-engine')
  const authorityStage = await computeAuthorityStage({
    organizationId: params.organizationId,
    externalSystem: 'default',
    workflowName: 'default',
  }).catch(() => 'advisory' as const)
  
  // Get origin
  const { computeOrigin } = await import('@/lib/derived-reality/state-engine')
  const origin = settlement
    ? computeOrigin({
        finalityLevel: finality,
        hasSettlement: true,
        isEnforced: false,
      })
    : 'observed'

  let satisfies_intent = false
  let intent_pending = false
  try {
    const { getIntentSignalsForState } = await import('@/lib/intent/resolution-engine')
    const signals = await getIntentSignalsForState(
      supabase,
      params.organizationId,
      params.subjectType,
      params.subjectFingerprint,
      (executionEvent as any)?.execution_event_id
    )
    satisfies_intent = signals.satisfies_intent
    intent_pending = signals.intent_pending
  } catch {
    // best-effort
  }
  
  return {
    subject: {
      type: params.subjectType,
      fingerprint: params.subjectFingerprint,
    },
    state: (authState as any).state,
    finality,
    assumed,
    reliance,
    authority_stage: authorityStage,
    effective_at: (settlement as any)?.settled_at ?? (authState as any).verified_at ?? new Date().toISOString(),
    proof: {
      execution_event_id: (executionEvent as any)?.execution_event_id,
      settlement_id: (settlement as any)?.id,
      authoritative_state_id: (authState as any).id,
      hash_proof: (executionEvent as any)?.event_hash,
      chain_proof: (executionEvent as any)?.chain_proof ?? {},
    },
    confidence: parseFloat((authState as any).confidence ?? 0.5),
    origin,
    reliance_window_expires_at: (executionEvent as any)?.reliance_window_expires_at,
    execution_reference: (executionEvent as any)?.execution_event_id,
    canonical,
    truth_source: truthSource,
    satisfies_intent,
    intent_pending,
  }
}

/**
 * Build OperationalState from a derived state record (e.g. getDerivedState result).
 * truth_source='derived'; canonical only when finality >= firm and proof has execution_event_id.
 */
export function buildOperationalStateFromDerived(params: {
  subjectType: string
  subjectFingerprint: string
  state: string
  finality: 'soft' | 'firm' | 'irreversible'
  assumed: boolean
  effective_at: string
  proof?: OperationalState['proof']
}): OperationalState {
  const proof = params.proof ?? {}
  const hasExecutionEventId = !!proof.execution_event_id
  const canonical = isCanonicalAllowed('derived', params.finality, hasExecutionEventId)
  return {
    subject: { type: params.subjectType, fingerprint: params.subjectFingerprint },
    state: params.state,
    finality: params.finality,
    assumed: params.assumed,
    reliance: params.finality === 'irreversible' ? 'safe_to_rely' : params.finality === 'firm' ? 'safe_to_rely' : 'advisory',
    authority_stage: 'advisory',
    effective_at: params.effective_at,
    proof,
    canonical,
    truth_source: 'derived',
  }
}

/**
 * SECTION 4: Get state replay events from timestamp.
 * Allows systems to rebuild database from scratch using only ExecutionOS events.
 */
export async function getStateReplay(params: {
  organizationId: string
  fromTimestamp: Date
  subjectType?: string
  subjectFingerprint?: string
}): Promise<OperationalState[]> {
  const supabase = await createClient()
  
  let query = supabase
    .from('execution_events')
    .select('*')
    .eq('organization_id', params.organizationId)
    .gte('event_timestamp', params.fromTimestamp.toISOString())
    .order('event_timestamp', { ascending: true })
  
  if (params.subjectType) {
    query = query.eq('subject_type', params.subjectType)
  }
  if (params.subjectFingerprint) {
    query = query.eq('subject_fingerprint', params.subjectFingerprint)
  }
  
  const { data: events } = await query.limit(1000)
  
  if (!events || events.length === 0) return []
  
  // Build OperationalState for each event
  const states: OperationalState[] = []
  for (const event of events) {
    const e = event as any
    
    // Get authoritative state at time of event
    const { data: authState } = await supabase
      .from('authoritative_states')
      .select('*')
      .eq('id', e.authoritative_state_id)
      .single()
    
    if (!authState) continue
    
    const state = await buildOperationalState({
      organizationId: params.organizationId,
      subjectType: e.subject_type,
      subjectFingerprint: e.subject_fingerprint,
    })
    
    if (state) {
      // Override effective_at with event timestamp for replay
      state.effective_at = e.event_timestamp
      states.push(state)
    }
  }
  
  return states
}
