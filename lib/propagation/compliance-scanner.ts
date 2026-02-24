/**
 * NETWORK PROPAGATION ENGINE — Compliance scanner (org-level)
 * When transaction_intents are created or gate middleware runs: record compliance;
 * if required+gateMode but token missing/invalid => noncompliant; escalate after >= 3.
 */

import { createClient } from '@/lib/supabase/server'
import { createGateViolation } from '@/lib/enforcement/violations'
import { computeWorkflowRequirementState } from '@/lib/propagation/workflow-requirement-engine'

const NONCOMPLIANCE_ESCALATE_THRESHOLD = 3

export interface RecordComplianceInput {
  organizationId: string
  system: string
  workflowName: string
  hadValidToken: boolean
  violationId?: string
}

/**
 * Record compliance check: update workflow_compliance_status; if required+gate but no token, mark noncompliant.
 * If noncompliance_count_30d >= 3, create critical violation and escalate.
 */
export async function recordComplianceCheck(input: RecordComplianceInput): Promise<void> {
  const supabase = await createClient()
  const state = await computeWorkflowRequirementState({
    system: input.system,
    workflowName: input.workflowName,
    organizationId: input.organizationId,
  })

  const required = state.required
  const gateMode = state.gateMode
  const compliant = !(required && gateMode) || input.hadValidToken

  const { data: existing } = await supabase
    .from('workflow_compliance_status')
    .select('id, noncompliance_count_30d, last_violation_id')
    .eq('organization_id', input.organizationId)
    .eq('system', input.system)
    .eq('workflow_name', input.workflowName)
    .single()

  const prevCount = (existing as any)?.noncompliance_count_30d ?? 0
  const newCount = compliant ? 0 : prevCount + 1

  await supabase
    .from('workflow_compliance_status')
    .upsert(
      {
        organization_id: input.organizationId,
        system: input.system,
        workflow_name: input.workflowName,
        required,
        gate_mode: gateMode,
        last_seen_at: new Date().toISOString(),
        compliant,
        noncompliance_count_30d: newCount,
        last_violation_id: input.violationId ?? (existing as any)?.last_violation_id ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'organization_id,system,workflow_name' }
    )

  if (!compliant && newCount >= NONCOMPLIANCE_ESCALATE_THRESHOLD) {
    try {
      await createGateViolation({
        organizationId: input.organizationId,
        externalSystem: input.system,
        workflowName: input.workflowName,
        subjectType: 'service_access',
        subjectFingerprint: `compliance-escalation-${input.workflowName}`,
        intendedAction: 'approve',
        reason: 'invalid_token',
      })
    } catch (e) {
      console.warn('[NPE] Escalation gate violation failed:', e)
    }
  }
}

/**
 * Record that an intent was created (pre-check): if metadata indicates token was used, compliant.
 */
export async function recordIntentCompliance(params: {
  organizationId: string | null
  externalSystem: string
  workflowName: string
  hadTokenInMetadata: boolean
}): Promise<void> {
  if (!params.organizationId) return
  await recordComplianceCheck({
    organizationId: params.organizationId,
    system: params.externalSystem,
    workflowName: params.workflowName,
    hadValidToken: params.hadTokenInMetadata,
  })
}
