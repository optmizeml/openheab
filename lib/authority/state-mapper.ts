/**
 * PROTOCOL MIGRATION — Map authority decisions to OperationalState
 * 
 * ExecutionOS never tells software what to do.
 * ExecutionOS describes what is true.
 * 
 * This function converts internal authority logic into state semantics.
 */

import type { OperationalState } from '@/lib/standard/state-primitive'
import type { AuthorityCheckOutput } from './types'
import { buildOperationalState } from '@/lib/standard/state-primitive'
import { computeAuthorityStage } from '@/lib/assumption/assumption-engine'
import { computeRelianceLevel } from '@/lib/reliance/reliance-engine'
import { isCanonicalState } from '@/lib/origination/canonical-enforcement'

/**
 * Map authority check result to OperationalState.
 * 
 * Mapping rules:
 * - DENY + CONTRADICTION → state = "conflict", canonical = false, authority_stage = blocking
 * - DENY (other) → authority_stage = blocking
 * - ALLOW → authority_stage = advisory or native (depending on workflow mode)
 * - REVIEW → finality = soft, authority_stage = advisory
 * - FAST PATH → finality = irreversible (already computed from settlement)
 */
export async function mapAuthorityToState(params: {
  organizationId: string | null | undefined
  subjectType: string
  subjectFingerprint: string
  authorityResult: AuthorityCheckOutput
  settlementFinality?: 'soft' | 'firm' | 'irreversible'
  externalSystem?: string
  workflowName?: string
  hasCoverage?: boolean
}): Promise<OperationalState> {
  const {
    organizationId,
    subjectType,
    subjectFingerprint,
    authorityResult,
    settlementFinality = 'soft',
    externalSystem,
    workflowName,
    hasCoverage = false,
  } = params

  // Try to get existing state first
  let baseState: OperationalState | null = null
  if (organizationId) {
    try {
      baseState = await buildOperationalState({
        organizationId,
        subjectType,
        subjectFingerprint,
      })
    } catch (e) {
      // If buildOperationalState fails (e.g., no authoritative state), continue with null
      console.debug('[StateMapper] No existing state found', e)
    }
  }

  // Compute authority stage
  const authorityStage = externalSystem && workflowName && organizationId
    ? await computeAuthorityStage({
        organizationId,
        externalSystem,
        workflowName,
      }).catch(() => 'advisory' as const)
    : 'advisory'

  // Compute reliance level
  const relianceLevel = computeRelianceLevel({
    finalityLevel: settlementFinality,
    hasCoverage,
  })

  // Handle contradictions: state = "conflict"
  if (authorityResult.decision === 'deny' && authorityResult.reasonCode === 'CONTRADICTION') {
    return {
      subject: {
        type: subjectType,
        fingerprint: subjectFingerprint,
      },
      state: 'conflict', // STEP 4: Contradictions produce conflicting state
      finality: settlementFinality,
      assumed: false,
      reliance: 'advisory', // Conflicts are never safe to rely on
      authority_stage: 'blocking', // STEP 4: Contradictions block
      effective_at: new Date().toISOString(),
      proof: {
        authoritative_state_id: authorityResult.stateId,
      },
      canonical: false, // STEP 4: Contradictions are never canonical
      truth_source: 'synthetic',
    }
  }

  // Use base state if available, otherwise construct minimal state
  if (baseState) {
    // Override fields based on authority result
    return {
      ...baseState,
      authority_stage: authorityResult.decision === 'deny' ? 'blocking' : authorityStage,
      // If deny (non-contradiction), keep existing state but mark as blocking
      // If allow, use computed authority stage
      // If review, use advisory
      finality: authorityResult.decision === 'review' ? 'soft' : baseState.finality,
      reliance: relianceLevel,
    }
  }

  // No existing state - get authoritative state from database
  const { getAuthoritativeState } = await import('./authority-service')
  const authState = await getAuthoritativeState(
    organizationId ?? null,
    subjectType as any,
    subjectFingerprint
  )

  // Determine state value
  let stateValue: string
  if (authorityResult.decision === 'deny' && authorityResult.reasonCode !== 'CONTRADICTION') {
    stateValue = 'blocked' // Deny without contradiction = blocked state
  } else if (authState) {
    stateValue = authState.state // Use authoritative state if available
  } else {
    stateValue = 'unknown' // No state information available
  }

  const finality = authorityResult.decision === 'review' ? 'soft' : settlementFinality
  const assumed = finality === 'irreversible'

  // Check canonical status (requires execution event + firm+ finality)
  const canonical = organizationId && authorityResult.decision === 'allow'
    ? isCanonicalState({
        executionEventId: 'pending', // Will be created if allow
        finalityLevel: finality,
      })
    : false

  return {
    subject: {
      type: subjectType,
      fingerprint: subjectFingerprint,
    },
    state: stateValue,
    finality,
    assumed,
    reliance: relianceLevel,
    authority_stage: authorityResult.decision === 'deny' ? 'blocking' : authorityStage,
    effective_at: authState?.expiresAt?.toISOString() ?? new Date().toISOString(),
    proof: {
      authoritative_state_id: authState?.id ?? authorityResult.stateId,
    },
    canonical,
    confidence: authState?.confidence ?? authorityResult.confidence,
    truth_source: 'synthetic',
  }
}
