/**
 * LIABILITY & INSURANCE CONVERSION LAYER — Coverage evaluation engine.
 * Only enforce-mode workflows eligible; ≥2 verification classes; confidence > threshold; no violations; counterparty accepts.
 */

import { createClient } from '@/lib/supabase/server'
import type { VerificationBasisSummary } from '@/lib/authority/types'

const CONFIDENCE_THRESHOLD = 0.85
const MIN_VERIFICATION_CLASSES = 2

export type CoverageType = 'billing' | 'access' | 'cancellation' | 'refund' | 'compliance'

export interface EvaluateCoverageInput {
  organizationId: string | null
  delegationIntentId?: string
  subjectType: string
  subjectFingerprint: string
  externalSystem: string
  workflowName: string
  executionMode: 'assist' | 'execute' | 'enforce'
  verification: VerificationBasisSummary | null
  confidence: number
  trustTier: number
  coverageType?: CoverageType
}

export interface EvaluateCoverageResult {
  covered: boolean
  coverage_amount: number
  reason: string
  coverage_id?: string
  policy_version?: string
}

/**
 * Map subject_type / workflow to coverage_type for lookup.
 */
function inferCoverageType(subjectType: string, intendedAction?: string): CoverageType {
  if (subjectType === 'invoice' || intendedAction === 'pay') return 'billing'
  if (subjectType === 'account_status' || subjectType === 'service_access') return 'access'
  if (subjectType === 'subscription' && intendedAction === 'cancel') return 'cancellation'
  if (subjectType === 'refund' || intendedAction === 'refund') return 'refund'
  return 'compliance'
}

/**
 * Evaluate coverage eligibility for a confirmed delegated execution.
 * Rules: enforce mode only; ≥2 verification classes; confidence > threshold; no active violations; counterparty accepts ExecutionOS state.
 */
export async function evaluateCoverageEligibility(input: EvaluateCoverageInput): Promise<EvaluateCoverageResult> {
  const supabase = await createClient()

  if (!input.organizationId) {
    return { covered: false, coverage_amount: 0, reason: 'no_organization' }
  }

  if (input.executionMode !== 'enforce') {
    return { covered: false, coverage_amount: 0, reason: 'only_enforce_mode_eligible' }
  }

  const classes = input.verification?.independenceClasses ?? []
  const classCount = input.verification?.classCount ?? classes.length
  if (classCount < MIN_VERIFICATION_CLASSES) {
    return { covered: false, coverage_amount: 0, reason: 'insufficient_verification_classes' }
  }

  if (input.confidence < CONFIDENCE_THRESHOLD) {
    return { covered: false, coverage_amount: 0, reason: 'confidence_below_threshold' }
  }

  const { data: openViolation } = await supabase
    .from('operational_violations')
    .select('id')
    .eq('organization_id', input.organizationId)
    .in('status', ['open', 'remediating'])
    .limit(1)
    .single()
  if (openViolation) {
    return { covered: false, coverage_amount: 0, reason: 'active_violations' }
  }

  const coverageType = input.coverageType ?? inferCoverageType(input.subjectType)
  const { data: coverage } = await supabase
    .from('liability_coverages')
    .select('id, max_coverage_amount, deductible, policy_version')
    .eq('organization_id', input.organizationId)
    .eq('coverage_type', coverageType)
    .eq('active', true)
    .or('expires_at.is.null,expires_at.gt.' + new Date().toISOString())
    .order('issued_at', { ascending: false })
    .limit(1)
    .single()

  if (!coverage) {
    return { covered: false, coverage_amount: 0, reason: 'no_active_coverage' }
  }

  const { data: policy } = await supabase
    .from('state_acceptance_policies')
    .select('accepted_from_executionos')
    .eq('organization_id', input.organizationId)
    .eq('subject_type', input.subjectType)
    .single()

  if (!(policy as any)?.accepted_from_executionos) {
    return { covered: false, coverage_amount: 0, reason: 'counterparty_does_not_accept_executionos_state' }
  }

  const maxCoverage = Number((coverage as any).max_coverage_amount ?? 0)
  const deductible = Number((coverage as any).deductible ?? 0)
  const coverageAmount = Math.max(0, maxCoverage - deductible)
  const riskScore = 1 - input.confidence

  return {
    covered: true,
    coverage_amount: coverageAmount,
    reason: 'eligible',
    coverage_id: (coverage as any).id,
    policy_version: (coverage as any).policy_version,
  }
}

/**
 * Create covered_executions record after confirmed delegated execution.
 */
export async function recordCoveredExecution(params: {
  delegationIntentId: string
  attestationId?: string
  authoritativeStateId?: string
  coverageId: string
  covered: boolean
  coverageAmount: number
  riskScore: number
}): Promise<string> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('covered_executions')
    .insert({
      delegation_intent_id: params.delegationIntentId,
      attestation_id: params.attestationId ?? null,
      authoritative_state_id: params.authoritativeStateId ?? null,
      coverage_id: params.coverageId,
      covered: params.covered,
      coverage_amount: params.coverageAmount,
      risk_score: params.riskScore,
    })
    .select('id')
    .single()
  if (error) throw error
  return (data as any)?.id ?? ''
}
