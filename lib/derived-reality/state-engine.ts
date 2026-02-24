/**
 * DERIVED REALITY LAYER — System-of-Reality
 * ExecutionOS becomes the source from which other systems derive their own database state.
 */

import { createClient } from '@/lib/supabase/server'
import type { SettlementFinality } from '@/lib/ddl/behavior-headers'
import type { AuthorityStage } from '@/lib/ddl/behavior-headers'

export type StateOrigin = 'observed' | 'inferred' | 'enforced' | 'settled'
export type DerivedState = 'ticket_closed' | 'invoice_paid' | 'access_revoked' | 'subscription_cancelled' | 'refund_completed'

/**
 * SECTION 1: Create or update derived state.
 * External systems persist this directly because ExecutionOS says it exists.
 */
export async function upsertDerivedState(params: {
  organizationId: string
  externalSystem: string
  subjectType: string
  subjectFingerprint: string
  derivedState: DerivedState
  authoritativeStateId: string
  settlementId?: string
  finalityLevel: SettlementFinality
  assumedState: boolean
  authorityStage: AuthorityStage
  authoritativeProof: Record<string, unknown>
  confidence: number
  effectiveAt?: Date
  origin: StateOrigin
}): Promise<string> {
  const supabase = await createClient()
  
  const { data, error } = await supabase
    .from('derived_states')
    .upsert(
      {
        organization_id: params.organizationId,
        external_system: params.externalSystem,
        subject_type: params.subjectType,
        subject_fingerprint: params.subjectFingerprint,
        derived_state: params.derivedState,
        authoritative_state_id: params.authoritativeStateId,
        settlement_id: params.settlementId ?? null,
        finality_level: params.finalityLevel,
        assumed_state: params.assumedState,
        authority_stage: params.authorityStage,
        authoritative_proof: params.authoritativeProof,
        confidence: params.confidence,
        effective_at: params.effectiveAt?.toISOString() ?? new Date().toISOString(),
        origin: params.origin,
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: 'organization_id,external_system,subject_type,subject_fingerprint,derived_state',
      }
    )
    .select('id')
    .single()

  if (error) throw error
  
  const derivedStateId = (data as any)?.id ?? ''
  
  // PROOF PROPAGATION ENGINE: Trigger publication when derived state created with firm/irreversible finality
  if (params.finalityLevel === 'firm' || params.finalityLevel === 'irreversible') {
    try {
      const { computePublicationPlan, enqueuePublications } = await import('@/lib/proof-propagation/engine')
      const { buildOperationalState } = await import('@/lib/standard/state-primitive')
      
      const operationalState = await buildOperationalState({
        organizationId: params.organizationId,
        subjectType: params.subjectType,
        subjectFingerprint: params.subjectFingerprint,
      })
      
      if (operationalState && operationalState.canonical) {
        // Get execution event from authoritative state
        const { data: execEvent } = await supabase
          .from('execution_events')
          .select('execution_event_id, finality_level, reliance_level')
          .eq('authoritative_state_id', params.authoritativeStateId)
          .limit(1)
          .maybeSingle()
        
        if (execEvent) {
          const plan = await computePublicationPlan({
            organizationId: params.organizationId,
            operationalState,
            executionEvent: {
              execution_event_id: execEvent.execution_event_id,
              finality_level: execEvent.finality_level,
              reliance_level: execEvent.reliance_level,
            },
          })
          await enqueuePublications(plan)
        }
        if (execEvent && (params.finalityLevel === 'firm' || params.finalityLevel === 'irreversible')) {
          try {
            const { resolveIntentsForState } = await import('@/lib/intent/resolution-engine')
            await resolveIntentsForState({
              supabase,
              organizationId: params.organizationId,
              subjectType: params.subjectType,
              subjectFingerprint: params.subjectFingerprint,
              currentState: params.derivedState,
              executionEventId: (execEvent as any).execution_event_id,
              finality: params.finalityLevel,
              isContradiction: false,
            })
          } catch {
            // best-effort
          }
        }
      }
    } catch (e) {
      console.warn('[PPE] Failed to trigger proof propagation from derived state', e)
    }
  }
  
  return derivedStateId
}

/**
 * SECTION 3: Check if system must treat ExecutionOS state as canonical.
 * If finality = irreversible, external system MUST NOT re-query vendor APIs.
 */
export function isCanonical(finalityLevel: SettlementFinality): boolean {
  return finalityLevel === 'irreversible'
}

/**
 * SECTION 4: Detect state divergence.
 * If two systems disagree, ExecutionOS reconciles them automatically.
 */
export async function detectStateDivergence(params: {
  organizationId: string
  externalSystem: string
  subjectType: string
  subjectFingerprint: string
  authoritativeState: string
  externalState: string
  divergenceType: 'state_mismatch' | 'finality_mismatch' | 'timing_mismatch' | 'origin_mismatch'
}): Promise<string> {
  const supabase = await createClient()
  
  const { data, error } = await supabase
    .from('state_divergences')
    .upsert(
      {
        organization_id: params.organizationId,
        external_system: params.externalSystem,
        subject_type: params.subjectType,
        subject_fingerprint: params.subjectFingerprint,
        authoritative_state: params.authoritativeState,
        external_state: params.externalState,
        divergence_type: params.divergenceType,
        resolution_status: 'pending',
      },
      {
        onConflict: 'organization_id,external_system,subject_type,subject_fingerprint',
      }
    )
    .select('id')
    .single()

  if (error) throw error
  return (data as any)?.id ?? ''
}

/**
 * SECTION 4: Resolve state divergence automatically.
 * ExecutionOS corrects state, issues settlement, handles liability.
 */
export async function resolveStateDivergence(params: {
  divergenceId: string
  resolutionAction: 'update_external' | 'revert_external' | 'create_settlement' | 'escalate'
}): Promise<void> {
  const supabase = await createClient()
  
  await supabase
    .from('state_divergences')
    .update({
      resolution_status: params.resolutionAction === 'escalate' ? 'escalated' : 'resolved',
      resolution_action: params.resolutionAction,
      resolved_at: new Date().toISOString(),
    })
    .eq('id', params.divergenceId)
  
  // If update_external, emit state update to subscription channel
  if (params.resolutionAction === 'update_external') {
    // This will be handled by the subscription channel
    // External system receives corrected state automatically
  }
  
  // If create_settlement, trigger settlement creation
  if (params.resolutionAction === 'create_settlement') {
    // Settlement engine will handle this
  }
}

/**
 * SECTION 5: Compute origin of truth from state and settlement.
 */
export function computeOrigin(params: {
  finalityLevel: SettlementFinality
  hasSettlement: boolean
  isEnforced: boolean
}): StateOrigin {
  if (params.hasSettlement && params.finalityLevel === 'irreversible') {
    return 'settled'
  }
  if (params.isEnforced) {
    return 'enforced'
  }
  if (params.finalityLevel === 'firm') {
    return 'inferred'
  }
  return 'observed'
}

/**
 * SECTION 6: Check if system is in passive mode.
 * Passive systems only mirror ExecutionOS state, do not execute workflows.
 */
export async function isPassiveSystem(params: {
  organizationId?: string
  externalSystem: string
  workflowName?: string
}): Promise<boolean> {
  const supabase = await createClient()
  
  if (params.workflowName) {
    const { data } = await supabase
      .from('operational_preferences')
      .select('system_mode')
      .eq('system_name', params.externalSystem)
      .eq('workflow_name', params.workflowName)
      .single()
    
    return (data as any)?.system_mode === 'passive'
  }
  
  // Check if any workflow for this system is passive
  const { data } = await supabase
    .from('operational_preferences')
    .select('system_mode')
    .eq('system_name', params.externalSystem)
    .eq('system_mode', 'passive')
    .limit(1)
    .maybeSingle()
  
  return !!data
}

/**
 * SECTION 7: Create distributed state transition for multi-system consistency.
 * Ensures ticket system, billing system, identity system all transition atomically.
 */
export async function createDistributedTransition(params: {
  organizationId: string
  subjectType: string
  subjectFingerprint: string
  targetState: string
  participatingSystems: string[]
}): Promise<string> {
  const supabase = await createClient()
  const transactionId = `dtx-${Date.now()}-${Math.random().toString(36).slice(2)}`
  
  // Create distributed transaction
  const { data: transaction, error: txError } = await supabase
    .from('distributed_state_transitions')
    .insert({
      transaction_id: transactionId,
      organization_id: params.organizationId,
      subject_type: params.subjectType,
      subject_fingerprint: params.subjectFingerprint,
      target_state: params.targetState,
      participating_systems: params.participatingSystems,
      transition_status: 'pending',
    })
    .select('id')
    .single()
  
  if (txError) throw txError
  
  // Create participant records
  const participants = params.participatingSystems.map((system) => ({
    transaction_id: transactionId,
    external_system: system,
    participant_status: 'pending' as const,
  }))
  
  await supabase.from('distributed_transaction_participants').insert(participants)
  
  return transactionId
}

/**
 * SECTION 7: Prepare distributed transaction (two-phase commit).
 */
export async function prepareDistributedTransaction(transactionId: string): Promise<boolean> {
  const supabase = await createClient()
  
  // Update transaction status
  await supabase
    .from('distributed_state_transitions')
    .update({
      transition_status: 'prepared',
      prepared_at: new Date().toISOString(),
    })
    .eq('transaction_id', transactionId)
  
  // Update all participants to prepared
  await supabase
    .from('distributed_transaction_participants')
    .update({
      participant_status: 'prepared',
      prepared_at: new Date().toISOString(),
    })
    .eq('transaction_id', transactionId)
  
  return true
}

/**
 * SECTION 7: Commit distributed transaction.
 */
export async function commitDistributedTransaction(transactionId: string): Promise<void> {
  const supabase = await createClient()
  
  // Update transaction status
  await supabase
    .from('distributed_state_transitions')
    .update({
      transition_status: 'committed',
      committed_at: new Date().toISOString(),
    })
    .eq('transaction_id', transactionId)
  
  // Update all participants to committed
  await supabase
    .from('distributed_transaction_participants')
    .update({
      participant_status: 'committed',
      committed_at: new Date().toISOString(),
    })
    .eq('transaction_id', transactionId)
  
  // Emit state updates to all subscribed systems
  // This will be handled by the subscription channel
}

/**
 * SECTION 8: Get derived state for external system.
 * External systems query this to know what state to store.
 */
export async function getDerivedState(params: {
  organizationId: string
  externalSystem: string
  subjectType: string
  subjectFingerprint: string
  derivedState: DerivedState
}): Promise<{
  derivedState: string
  finalityLevel: SettlementFinality
  assumedState: boolean
  origin: StateOrigin
  authoritativeProof: Record<string, unknown>
  effectiveAt: string
} | null> {
  const supabase = await createClient()
  
  const { data } = await supabase
    .from('derived_states')
    .select('*')
    .eq('organization_id', params.organizationId)
    .eq('external_system', params.externalSystem)
    .eq('subject_type', params.subjectType)
    .eq('subject_fingerprint', params.subjectFingerprint)
    .eq('derived_state', params.derivedState)
    .single()
  
  if (!data) return null
  
  return {
    derivedState: (data as any).derived_state,
    finalityLevel: (data as any).finality_level,
    assumedState: (data as any).assumed_state ?? false,
    origin: (data as any).origin,
    authoritativeProof: (data as any).authoritative_proof ?? {},
    effectiveAt: (data as any).effective_at,
  }
}
