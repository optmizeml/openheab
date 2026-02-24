/**
 * ECONOMIC LOCK-IN LAYER — Decision Authority & State
 * Real-time operational oracle: allow / deny / review based on authoritative state and confidence.
 */

import { createClient } from '@/lib/supabase/server'
import {
  computeDecisionConfidence,
  getHistoricalAccuracy,
  getTrustTier,
} from './confidence-economics'
import type {
  SubjectType,
  IntendedAction,
  AuthorityCheckInput,
  AuthorityCheckOutput,
  RiskLevel,
  VerificationBasisSummary,
  OperationalValidityState,
  ConsequenceMode,
} from './types'
import {
  computeValidityAndConsequence,
  consequenceToHeader,
} from '@/lib/enforcement/operational-validity'

const ALLOW_THRESHOLD = 0.85
const DENY_CONTRADICTION = true
const REVIEW_THRESHOLD = 0.6

/**
 * Get authoritative state for subject.
 * When organizationId is null/empty, looks up by subject only (first match).
 */
export async function getAuthoritativeState(
  organizationId: string | null,
  subjectType: SubjectType,
  subjectFingerprint: string
): Promise<{
  id: string
  state: string
  confidence: number
  verificationBasis: VerificationBasisSummary
  expiresAt?: Date
} | null> {
  const supabase = await createClient()
  let query = supabase
    .from('authoritative_states')
    .select('*')
    .eq('subject_type', subjectType)
    .eq('subject_fingerprint', subjectFingerprint)
    .order('verified_at', { ascending: false })
    .limit(1)
  if (organizationId) {
    query = query.eq('organization_id', organizationId)
  }
  const { data } = await query.single()

  if (!data) return null

  const basis = (data.verification_basis_json as Record<string, unknown>) ?? {}
  const classes = (basis.independenceClasses as string[]) ?? []
  const verificationBasis: VerificationBasisSummary = {
    independenceClasses: classes,
    classCount: classes.length,
    verificationStrength: (basis.verificationStrength as number) ?? 0.8,
    historicalAccuracy: basis.historicalAccuracy as number,
    networkConsensus: basis.networkConsensus as number,
    blueprintReliability: basis.blueprintReliability as number,
    trustTier: basis.trustTier as number,
  }

  return {
    id: data.id,
    state: data.state,
    confidence: parseFloat(data.confidence ?? 0.5),
    verificationBasis,
    expiresAt: data.expires_at ? new Date(data.expires_at) : undefined,
  }
}

/**
 * Check if intended action is allowed by current authoritative state.
 */
function actionAllowedByState(state: string, intendedAction: IntendedAction): boolean | 'contradiction' {
  const invalidStates = ['invalid', 'revoked']
  const validStates = ['valid']

  switch (intendedAction) {
    case 'pay':
    case 'renew':
    case 'grant_access':
    case 'approve':
    case 'refund':
      if (invalidStates.includes(state)) return 'contradiction'
      return validStates.includes(state)
    case 'close_ticket':
      return true
    case 'cancel':
      return validStates.includes(state) || state === 'pending'
    default:
      return state !== 'revoked'
  }
}

/**
 * Decision Authority: allow | deny | review.
 * When organizationId is null/empty, state is looked up by subject only; consequence may be liability_risk when org unknown.
 */
export async function checkAuthority(input: AuthorityCheckInput): Promise<AuthorityCheckOutput> {
  const orgId = input.organizationId || null
  const authState = await getAuthoritativeState(
    orgId,
    input.subjectType,
    input.subjectFingerprint
  )

  const historicalAccuracy = orgId ? await getHistoricalAccuracy(orgId) : 0
  const trustTier = orgId ? await getTrustTier(orgId) : 0

  if (!authState) {
    return {
      decision: 'review',
      riskLevel: 'medium',
      confidence: 0,
      reasonCode: 'NO_STATE',
      reason: 'No authoritative state for subject',
      operationalValidity: 'unknown' as OperationalValidityState,
      consequence: orgId ? ('dispute_risk' as ConsequenceMode) : ('liability_risk' as ConsequenceMode),
    }
  }

  const allowed = actionAllowedByState(authState.state, input.intendedAction)
  if (allowed === 'contradiction') {
    return {
      decision: 'deny',
      riskLevel: 'critical',
      confidence: authState.confidence,
      reasonCode: 'CONTRADICTION',
      reason: `State is ${authState.state}; action ${input.intendedAction} not permitted`,
      operationalValidity: 'invalid',
      consequence: 'reversible',
      stateId: authState.id,
    }
  }

  // COORDINATION GRAVITY SECTION 5: Interaction tax - unverified participants require more verification classes
  let verificationBasis = authState.verificationBasis
  if (orgId) {
    try {
      const { getParticipationClass } = await import('@/lib/gravity/participation')
      const participation = await getParticipationClass(orgId)
      if (participation === 'unverified' || participation === 'adversarial') {
        // Require additional verification classes for unverified/adversarial
        verificationBasis = {
          ...verificationBasis,
          classCount: verificationBasis.classCount + 1, // Extra verification required
        }
      }
    } catch {
      // Ignore errors, use original basis
    }
  }
  
  const confidence = computeDecisionConfidence(verificationBasis, {
    historicalAccuracy,
    trustTier,
  })

  const { validityState, consequenceMode } = computeValidityAndConsequence(
    confidence,
    authState.state,
    ALLOW_THRESHOLD
  )
  const consequenceHeader = consequenceToHeader(consequenceMode)

  if (confidence >= ALLOW_THRESHOLD && allowed) {
    return {
      decision: 'allow',
      riskLevel: confidence >= 0.95 ? 'low' : 'medium',
      confidence,
      reasonCode: 'HIGH_CONFIDENCE',
      operationalValidity: validityState as OperationalValidityState,
      consequence: consequenceHeader,
    }
  }

  if (confidence < REVIEW_THRESHOLD || !allowed) {
    return {
      decision: 'deny',
      riskLevel: 'high',
      confidence,
      reasonCode: confidence < REVIEW_THRESHOLD ? 'LOW_CONFIDENCE' : 'STATE_DENY',
      operationalValidity: validityState as OperationalValidityState,
      consequence: consequenceHeader,
    }
  }

  return {
    decision: 'review',
    riskLevel: 'medium',
    confidence,
    reasonCode: 'REVIEW_REQUIRED',
    reason: 'Confidence below auto-allow threshold',
    operationalValidity: validityState as OperationalValidityState,
    consequence: consequenceHeader,
  }
}

/**
 * Record or update authoritative state (called when ExecutionOS verifies outcome).
 */
export async function upsertAuthoritativeState(
  organizationId: string,
  subjectType: SubjectType,
  subjectFingerprint: string,
  state: string,
  verificationBasis: VerificationBasisSummary
): Promise<string> {
  const supabase = await createClient()
  const confidence = computeDecisionConfidence(verificationBasis)

  const { data, error } = await supabase
    .from('authoritative_states')
    .upsert(
      {
        organization_id: organizationId,
        subject_type: subjectType,
        subject_fingerprint: subjectFingerprint,
        state,
        confidence,
        verified_at: new Date().toISOString(),
        verification_basis_json: {
          ...verificationBasis,
          independenceClasses: verificationBasis.independenceClasses,
          classCount: verificationBasis.classCount,
        },
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: 'organization_id,subject_type,subject_fingerprint',
      }
    )
    .select('id')
    .single()

  if (error) throw error
  const stateId = data?.id ?? ''

  try {
    const { appendEvidenceLedgerEntry } = await import('@/lib/rrl/evidence-ledger')
    await appendEvidenceLedgerEntry({
      organizationId,
      recordType: 'verification',
      referenceId: stateId,
      payload: { subject_type: subjectType, subject_fingerprint: subjectFingerprint, state, confidence },
    })
  } catch (e) {
    console.warn('RRL evidence ledger append failed:', e)
  }

  if (state === 'invalid' || state === 'revoked') {
    try {
      const { revokeActiveTokensForSubject, notifyAuthorizationRevoked } = await import('./authorization-token')
      const revoked = await revokeActiveTokensForSubject(organizationId, subjectType, subjectFingerprint)
      if (revoked > 0) {
        await notifyAuthorizationRevoked(
          organizationId,
          subjectType,
          subjectFingerprint,
          `Authoritative state changed to ${state}; ${revoked} execution authorization(s) revoked`
        )
      }
    } catch (e) {
      console.warn('Revoke execution authorizations failed:', e)
    }
    try {
      const { checkContradictionAndCreateClaims } = await import('@/lib/licl/claims')
      await checkContradictionAndCreateClaims(organizationId, subjectType, subjectFingerprint, state)
    } catch (e) {
      console.warn('LICL contradiction claims check failed:', e)
    }
  }

  const { notifySubscriptions } = await import('./notify-subscriptions')
  await notifySubscriptions(organizationId, subjectType, subjectFingerprint, state, confidence)

  try {
    const { broadcastStateToCounterparties } = await import('@/lib/bilateral/shared-state-broadcast')
    const impliedAction = state === 'valid' ? 'close_ticket' : state === 'revoked' ? 'cancel_subscription' : 'approve_refund'
    await broadcastStateToCounterparties(
      organizationId,
      stateId,
      subjectType,
      subjectFingerprint,
      state,
      confidence,
      impliedAction
    )
    const { tryCreateSettlementsForState } = await import('@/lib/iosl/settlement-engine')
    await tryCreateSettlementsForState({
      authoritativeStateId: stateId,
      organizationId,
      subjectType,
      subjectFingerprint,
      state,
      confidence,
    })
    
    // EXPECTATION ENGINE: Track expectation realization when authoritative state changes
    try {
      const { trackExpectationRealization } = await import('@/lib/expectation/realization')
      await trackExpectationRealization({
        subjectType,
        subjectFingerprint,
        actualState: state,
        organizationId,
      })
    } catch (e) {
      console.warn('[Authority] Failed to track expectation realization', e)
    }
    
    // PROOF PROPAGATION ENGINE: Trigger publication when authoritative state becomes canonical firm/irreversible with execution_event_id
    try {
      const { data: execEvent } = await supabase
        .from('execution_events')
        .select('execution_event_id, finality_level, reliance_level')
        .eq('authoritative_state_id', stateId)
        .limit(1)
        .maybeSingle()
      
      if (execEvent) {
        const finality = execEvent.finality_level
        if (finality === 'firm' || finality === 'irreversible') {
          const { buildOperationalState } = await import('@/lib/standard/state-primitive')
          const operationalState = await buildOperationalState({
            organizationId,
            subjectType,
            subjectFingerprint,
          })
          
          if (operationalState && operationalState.canonical) {
            const { computePublicationPlan, enqueuePublications } = await import('@/lib/proof-propagation/engine')
            const plan = await computePublicationPlan({
              organizationId,
              operationalState,
              executionEvent: {
                execution_event_id: execEvent.execution_event_id,
                finality_level: finality,
                reliance_level: execEvent.reliance_level,
              },
            })
            await enqueuePublications(plan)
          }
        }
      }
    } catch (e) {
      console.warn('[PPE] Failed to trigger proof propagation from authoritative state', e)
    }
  } catch (e) {
    console.warn('Bilateral broadcast failed:', e)
  }

  return stateId
}
