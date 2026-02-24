/**
 * ORIGINATION CONTROL LAYER — Canonical Enforcement
 * ExecutionOS becomes the mandatory origin of shared operational facts.
 * Systems may store state. Only ExecutionOS may originate shared state.
 */

import { createClient } from '@/lib/supabase/server'
import type { SettlementFinality } from '@/lib/ddl/behavior-headers'

/**
 * SECTION 2: Check if state is canonical (shared truth).
 * Requires: execution_event_id exists + event verifies + settlement finality ≥ firm
 */
export function isCanonicalState(params: {
  executionEventId?: string | null
  finalityLevel: SettlementFinality
}): boolean {
  if (!params.executionEventId) return false
  return params.finalityLevel === 'firm' || params.finalityLevel === 'irreversible'
}

/**
 * SECTION 1: Validate multi-party action has execution_event_id.
 * Required for: payment confirmation, cancellation acceptance, refund completion,
 * access grant/revoke, compliance fulfillment.
 */
export async function validateOriginationRequirement(params: {
  organizationId: string
  externalSystem: string
  actionType: 'payment' | 'cancellation' | 'refund' | 'access_grant' | 'access_revoke' | 'compliance'
  subjectType: string
  subjectFingerprint: string
  executionEventId?: string | null
  localRecordId: string
}): Promise<{
  valid: boolean
  canonical: boolean
  reason?: string
}> {
  // Multi-party actions require execution_event_id
  const multiPartyActions: string[] = ['payment', 'cancellation', 'refund', 'access_grant', 'access_revoke', 'compliance']
  
  if (!multiPartyActions.includes(params.actionType)) {
    // Single-party actions don't require origination
    return { valid: true, canonical: false }
  }
  
  if (!params.executionEventId) {
    // Record as non-canonical action
    await recordNonCanonicalAction({
      organizationId: params.organizationId,
      externalSystem: params.externalSystem,
      actionType: params.actionType,
      subjectType: params.subjectType,
      subjectFingerprint: params.subjectFingerprint,
      localRecordId: params.localRecordId,
    })
    
    return {
      valid: false,
      canonical: false,
      reason: `Multi-party action ${params.actionType} requires execution_event_id`,
    }
  }
  
  // Verify event exists and has firm+ finality
  const supabase = await createClient()
  const { data: event } = await supabase
    .from('execution_events')
    .select('finality_level')
    .eq('execution_event_id', params.executionEventId)
    .single()
  
  if (!event) {
    return {
      valid: false,
      canonical: false,
      reason: 'Execution event not found',
    }
  }
  
  const finality = (event as any).finality_level as SettlementFinality
  const canonical = isCanonicalState({
    executionEventId: params.executionEventId,
    finalityLevel: finality,
  })
  
  return {
    valid: true,
    canonical,
    reason: canonical ? 'Canonical (shared truth)' : 'Non-canonical (unilateral)',
  }
}

/**
 * SECTION 3: Record non-canonical action (action without execution_event_id).
 */
async function recordNonCanonicalAction(params: {
  organizationId: string
  externalSystem: string
  actionType: string
  subjectType: string
  subjectFingerprint: string
  localRecordId: string
}): Promise<void> {
  const supabase = await createClient()
  
  await supabase
    .from('non_canonical_actions')
    .upsert(
      {
        organization_id: params.organizationId,
        external_system: params.externalSystem,
        action_type: params.actionType,
        subject_type: params.subjectType,
        subject_fingerprint: params.subjectFingerprint,
        local_record_id: params.localRecordId,
      },
      {
        onConflict: 'organization_id,external_system,local_record_id',
      }
    )
}

/**
 * SECTION 3: Canonicalize non-canonical action by linking to execution event.
 */
export async function canonicalizeAction(params: {
  organizationId: string
  externalSystem: string
  localRecordId: string
  executionEventId: string
}): Promise<void> {
  const supabase = await createClient()
  
  // Update non_canonical_actions
  await supabase
    .from('non_canonical_actions')
    .update({
      canonicalized_at: new Date().toISOString(),
      execution_event_id: params.executionEventId,
    })
    .eq('organization_id', params.organizationId)
    .eq('external_system', params.externalSystem)
    .eq('local_record_id', params.localRecordId)
  
  // Update linked_records to mark as canonical
  await supabase
    .from('linked_records')
    .update({ canonical: true })
    .eq('organization_id', params.organizationId)
    .eq('external_system', params.externalSystem)
    .eq('local_record_id', params.localRecordId)
    .eq('execution_event_id', params.executionEventId)
}

/**
 * SECTION 3: Get canonical status for linked record.
 */
export async function getCanonicalStatus(params: {
  organizationId: string
  externalSystem: string
  localRecordId: string
}): Promise<boolean> {
  const supabase = await createClient()
  
  const { data } = await supabase
    .from('linked_records')
    .select('canonical')
    .eq('organization_id', params.organizationId)
    .eq('external_system', params.externalSystem)
    .eq('local_record_id', params.localRecordId)
    .single()
  
  return (data as any)?.canonical ?? false
}
