/**
 * DEFAULT DEPENDENCY LAYER — Failure Ownership
 * 
 * SECTION 5: ExecutionOS detects and corrects divergences.
 * External systems must never repair themselves.
 * 
 * If local system diverges from state:
 * - ExecutionOS detects divergence
 * - ExecutionOS corrects it
 * - ExecutionOS emits corrective state
 */

import { createClient } from '@/lib/supabase/server'
import type { OperationalState } from './state-primitive'
import { buildOperationalState } from './state-primitive'

export interface DivergenceDetection {
  detected: boolean
  divergenceType: 'state_mismatch' | 'finality_downgrade' | 'canonical_conflict' | 'none'
  localState: unknown
  expectedState: OperationalState
  severity: 'critical' | 'warning' | 'info'
  correctiveAction?: OperationalState
}

/**
 * SECTION 5: Detect divergence between local state and ExecutionOS state.
 * 
 * External systems call this to check if their local state matches ExecutionOS.
 */
export async function detectDivergence(params: {
  organizationId: string
  subjectType: string
  subjectFingerprint: string
  localState: {
    state?: string
    finality?: string
    canonical?: boolean
    [key: string]: unknown
  }
}): Promise<DivergenceDetection> {
  const supabase = await createClient()
  const { organizationId, subjectType, subjectFingerprint, localState } = params

  // Get current ExecutionOS state
  const expectedState = await buildOperationalState({
    organizationId,
    subjectType,
    subjectFingerprint,
  })

  if (!expectedState) {
    return {
      detected: false,
      divergenceType: 'none',
      localState,
      expectedState: {
        subject: { type: subjectType, fingerprint: subjectFingerprint },
        state: 'unknown',
        finality: 'soft',
        assumed: false,
        reliance: 'advisory',
        authority_stage: 'advisory',
        effective_at: new Date().toISOString(),
        proof: {},
        canonical: false,
        truth_source: 'synthetic',
      },
      severity: 'info',
    }
  }

  // Check for state mismatch
  if (localState.state && localState.state !== expectedState.state) {
    // Critical if expected state is irreversible
    const severity = expectedState.finality === 'irreversible' ? 'critical' : 'warning'
    
    return {
      detected: true,
      divergenceType: 'state_mismatch',
      localState,
      expectedState,
      severity,
      correctiveAction: expectedState, // ExecutionOS state is always correct
    }
  }

  // Check for finality downgrade (local thinks it's higher than ExecutionOS)
  const finalityOrder: Record<string, number> = { soft: 0, firm: 1, irreversible: 2 }
  if (localState.finality && 
      finalityOrder[localState.finality as string] > finalityOrder[expectedState.finality]) {
    return {
      detected: true,
      divergenceType: 'finality_downgrade',
      localState,
      expectedState,
      severity: 'critical',
      correctiveAction: expectedState,
    }
  }

  // Check for canonical conflict (local thinks non-canonical is canonical)
  if (localState.canonical === true && !expectedState.canonical) {
    return {
      detected: true,
      divergenceType: 'canonical_conflict',
      localState,
      expectedState,
      severity: 'critical',
      correctiveAction: expectedState,
    }
  }

  return {
    detected: false,
    divergenceType: 'none',
    localState,
    expectedState,
    severity: 'info',
  }
}

/**
 * Emit corrective state to fix divergence.
 * 
 * External systems should apply this state immediately.
 */
export async function emitCorrectiveState(params: {
  organizationId: string
  subjectType: string
  subjectFingerprint: string
  divergence: DivergenceDetection
}): Promise<OperationalState> {
  const { divergence } = params

  if (!divergence.correctiveAction) {
    throw new Error('No corrective action available for this divergence')
  }

  // Record divergence for tracking
  const supabase = await createClient()
  await supabase
    .from('operational_violations')
    .insert({
      organization_id: params.organizationId,
      external_system: 'executionos', // ExecutionOS is correcting
      violation_type: 'state_divergence',
      violation_reason: `Divergence detected: ${divergence.divergenceType}. Corrective state emitted.`,
      subject_type: params.subjectType,
      subject_fingerprint: params.subjectFingerprint,
      escalation_level: divergence.severity === 'critical' ? 'critical' : 'warning',
    })
    .select()

  // Return corrective state (external system must apply this)
  return divergence.correctiveAction
}

/**
 * Check if local state needs correction and get corrective state.
 * 
 * This is the main function external systems should call periodically.
 */
export async function checkAndCorrectDivergence(params: {
  organizationId: string
  subjectType: string
  subjectFingerprint: string
  localState: {
    state?: string
    finality?: string
    canonical?: boolean
    [key: string]: unknown
  }
}): Promise<{ needsCorrection: boolean; correctiveState?: OperationalState }> {
  const divergence = await detectDivergence(params)

  if (!divergence.detected) {
    return { needsCorrection: false }
  }

  const correctiveState = await emitCorrectiveState({
    organizationId: params.organizationId,
    subjectType: params.subjectType,
    subjectFingerprint: params.subjectFingerprint,
    divergence,
  })

  return {
    needsCorrection: true,
    correctiveState,
  }
}

/**
 * Batch check multiple subjects for divergence.
 */
export async function batchCheckDivergence(params: {
  organizationId: string
  subjects: Array<{
    subjectType: string
    subjectFingerprint: string
    localState: {
      state?: string
      finality?: string
      canonical?: boolean
      [key: string]: unknown
    }
  }>
}): Promise<Array<{
  subject: { type: string; fingerprint: string }
  needsCorrection: boolean
  correctiveState?: OperationalState
}>> {
  const results = await Promise.all(
    params.subjects.map(async (subject) => {
      const check = await checkAndCorrectDivergence({
        organizationId: params.organizationId,
        subjectType: subject.subjectType,
        subjectFingerprint: subject.subjectFingerprint,
        localState: subject.localState,
      })

      return {
        subject: {
          type: subject.subjectType,
          fingerprint: subject.subjectFingerprint,
        },
        needsCorrection: check.needsCorrection,
        correctiveState: check.correctiveState,
      }
    })
  )

  return results
}
