/**
 * ECONOMIC ENFORCEMENT LAYER — Operation validity states
 * Whether the ACTION is operationally acceptable (not just mirror of authoritative_state).
 */

import { createClient } from '@/lib/supabase/server'
import type { SubjectType } from '@/lib/authority/types'

export type ValidityState = 'valid' | 'provisionally_valid' | 'invalid' | 'unknown' | 'revoked'
export type ConsequenceMode = 'none' | 'revert' | 'flag' | 'hold'

const PROVISIONAL_THRESHOLD = 0.75
const VALID_THRESHOLD = 0.85

/**
 * Compute validity state and consequence from authoritative confidence and dependency requirement.
 */
export function computeValidityAndConsequence(
  confidence: number,
  authState: string | null,
  minimumRequirement: number = 0.85
): { validityState: ValidityState; consequenceMode: ConsequenceMode } {
  if (authState === 'revoked' || authState === 'invalid') {
    return { validityState: 'invalid', consequenceMode: 'revert' }
  }
  if (!authState) {
    return { validityState: 'unknown', consequenceMode: 'flag' }
  }
  if (confidence >= minimumRequirement) {
    return { validityState: 'valid', consequenceMode: 'none' }
  }
  if (confidence >= PROVISIONAL_THRESHOLD) {
    return { validityState: 'provisionally_valid', consequenceMode: 'flag' }
  }
  return { validityState: 'invalid', consequenceMode: 'hold' }
}

/** Header value for X-ExecutionOS-Consequence */
export type ConsequenceHeaderValue = 'none' | 'reversible' | 'dispute_risk' | 'liability_risk'

/**
 * Map consequence_mode to header value (reversible = revert, dispute_risk = flag, liability_risk = hold).
 */
export function consequenceToHeader(mode: ConsequenceMode): ConsequenceHeaderValue {
  const map: Record<ConsequenceMode, ConsequenceHeaderValue> = {
    none: 'none',
    revert: 'reversible',
    flag: 'dispute_risk',
    hold: 'liability_risk',
  }
  return map[mode] ?? 'none'
}

/**
 * Upsert operational_validity after a check.
 */
export async function upsertOperationalValidity(
  organizationId: string,
  externalSystem: string,
  workflowName: string,
  subjectType: SubjectType,
  subjectFingerprint: string,
  validityState: ValidityState,
  consequenceMode: ConsequenceMode,
  options: {
    validatedByAttestationId?: string
    validatedConfidence?: number
    expiresAt?: Date
  }
): Promise<string> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('operational_validity')
    .upsert(
      {
        organization_id: organizationId,
        external_system: externalSystem,
        workflow_name: workflowName,
        subject_type: subjectType,
        subject_fingerprint: subjectFingerprint,
        validity_state: validityState,
        consequence_mode: consequenceMode,
        validated_by_attestation_id: options.validatedByAttestationId ?? null,
        validated_confidence: options.validatedConfidence ?? null,
        expires_at: options.expiresAt?.toISOString() ?? null,
        last_checked_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'organization_id,external_system,workflow_name,subject_fingerprint' }
    )
    .select('id')
    .single()

  if (error) throw error
  return (data as any)?.id ?? ''
}
