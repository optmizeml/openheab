/**
 * INVARIANT ENFORCEMENT — Operational violations tracking
 * Records violations when systems attempt to bypass ExecutionOS protocol rules.
 */

import { createClient } from '@/lib/supabase/server'

export type ViolationType =
  | 'invalid_finality_transition'
  | 'contradiction_ignored'
  | 'manual_action_after_deny'
  | 'bypass_executionos'
  | 'finality_downgrade_attempt'
  | 'duplicate_execution'
  | 'idempotency_violation'
  | 'redundant_execution'
  | 'counterfactual_execution'
  | 'noncompliant_native_required' // ECL SECTION 6
  | 'adversarial_drift' // ECL SECTION 8

export type EscalationLevel = 'warning' | 'gate_mode' | 'blocked'

export async function recordOperationalViolation(params: {
  organizationId?: string
  externalSystem?: string
  workflowName?: string
  violationType: ViolationType
  violationReason: string
  subjectType?: string
  subjectFingerprint?: string
  conflictBasis?: string
  escalationLevel?: EscalationLevel
}): Promise<void> {
  try {
    const supabase = await createClient()
    await supabase.from('operational_violations').insert({
      organization_id: params.organizationId ?? null,
      external_system: params.externalSystem ?? null,
      workflow_name: params.workflowName ?? null,
      violation_type: params.violationType,
      violation_reason: params.violationReason,
      subject_type: params.subjectType ?? null,
      subject_fingerprint: params.subjectFingerprint ?? null,
      conflict_basis: params.conflictBasis ?? null,
      escalation_level: params.escalationLevel ?? 'warning',
    })
  } catch (e) {
    console.error('[Invariants] Failed to record operational violation', e)
    // Don't throw - violation tracking should not break the flow
  }
}

export async function getViolationCount(params: {
  organizationId?: string
  externalSystem?: string
  violationType?: ViolationType
  since?: Date
}): Promise<number> {
  try {
    const supabase = await createClient()
    let query = supabase
      .from('operational_violations')
      .select('id', { count: 'exact', head: true })
      .is('resolved_at', null)

    if (params.organizationId) {
      query = query.eq('organization_id', params.organizationId)
    }
    if (params.externalSystem) {
      query = query.eq('external_system', params.externalSystem)
    }
    if (params.violationType) {
      query = query.eq('violation_type', params.violationType)
    }
    if (params.since) {
      query = query.gte('created_at', params.since.toISOString())
    }

    const { count } = await query
    return count ?? 0
  } catch (e) {
    console.error('[Invariants] Failed to get violation count', e)
    return 0
  }
}

export async function shouldEscalateToGateMode(params: {
  organizationId?: string
  externalSystem?: string
}): Promise<boolean> {
  const count = await getViolationCount({
    ...params,
    since: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // Last 7 days
  })
  // Escalate if 3+ violations in 7 days
  return count >= 3
}
