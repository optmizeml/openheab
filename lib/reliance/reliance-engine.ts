/**
 * RELIANCE MANDATE LAYER — Reliance Declaration and Enforcement
 * Makes trusting ExecutionOS the safest operational choice.
 */

import { createClient } from '@/lib/supabase/server'
import type { SettlementFinality } from '@/lib/ddl/behavior-headers'

export type RelianceLevel = 'advisory' | 'safe_to_rely' | 'must_rely'

/**
 * SECTION 1: Compute reliance level from finality and coverage.
 * Rules:
 * - soft finality → advisory
 * - firm finality → safe_to_rely
 * - irreversible + coverage → must_rely
 */
export function computeRelianceLevel(params: {
  finalityLevel: SettlementFinality
  hasCoverage: boolean
}): RelianceLevel {
  if (params.finalityLevel === 'irreversible' && params.hasCoverage) {
    return 'must_rely'
  }
  if (params.finalityLevel === 'firm') {
    return 'safe_to_rely'
  }
  return 'advisory'
}

/**
 * SECTION 2: Compute reliance risk (counterfactual liability signal).
 * Values: 0 = no added risk, 1 = minor, 2 = elevated, 3 = liability shift
 */
export function computeRelianceRisk(relianceLevel: RelianceLevel): number {
  const riskMap: Record<RelianceLevel, number> = {
    advisory: 0,
    safe_to_rely: 1,
    must_rely: 3, // Liability shift - ignoring assumes responsibility
  }
  return riskMap[relianceLevel]
}

/**
 * SECTION 4: Compute reliance window expiration.
 * Safe acceptance window during which trusting the event guarantees assumed correctness.
 */
export function computeRelianceWindow(relianceLevel: RelianceLevel): Date | null {
  if (relianceLevel === 'must_rely') {
    // Must_rely events have 30-day window for accounting/financial posting safety
    const expiresAt = new Date()
    expiresAt.setDate(expiresAt.getDate() + 30)
    return expiresAt
  }
  if (relianceLevel === 'safe_to_rely') {
    // Safe_to_rely events have 7-day window
    const expiresAt = new Date()
    expiresAt.setDate(expiresAt.getDate() + 7)
    return expiresAt
  }
  // Advisory events have no window
  return null
}

/**
 * SECTION 3: Detect counterfactual execution.
 * If external system performs action after must_rely, create violation.
 */
export async function detectCounterfactualExecution(params: {
  organizationId: string
  externalSystem: string
  workflowName: string
  executionEventId: string
  actionPerformed: string
  relianceLevel: RelianceLevel
}): Promise<void> {
  if (params.relianceLevel !== 'must_rely') {
    return // Only check for must_rely violations
  }

  const supabase = await createClient()

  // Check if event exists and is still within reliance window
  const { data: event } = await supabase
    .from('execution_events')
    .select('reliance_window_expires_at')
    .eq('execution_event_id', params.executionEventId)
    .single()

  if (!event) return

  const windowExpired = event.reliance_window_expires_at
    ? new Date(event.reliance_window_expires_at) < new Date()
    : false

  // Record violation
  const { recordOperationalViolation } = await import('@/lib/invariants/violations')
  await recordOperationalViolation({
    organizationId: params.organizationId,
    externalSystem: params.externalSystem,
    workflowName: params.workflowName,
    violationType: 'counterfactual_execution',
    violationReason: `External system performed ${params.actionPerformed} despite must_rely event ${params.executionEventId}${windowExpired ? ' (reliance window expired)' : ''}`,
    escalationLevel: 'gate_mode',
  })

  // Track in reliance_violations table
  await supabase
    .from('reliance_violations')
    .upsert(
      {
        organization_id: params.organizationId,
        external_system: params.externalSystem,
        workflow_name: params.workflowName,
        execution_event_id: params.executionEventId,
        violation_type: 'counterfactual_execution',
        action_performed: params.actionPerformed,
        reliance_level: params.relianceLevel,
        violation_count: 1,
      },
      {
        onConflict: 'organization_id,external_system,execution_event_id,violation_type',
      }
    )
    .then(({ data }) => {
      // Increment violation count if exists (upsert may return single row or array depending on options)
      const rows = Array.isArray(data) ? data : data ? [data] : []
      if (rows.length > 0) {
        const row = rows[0] as { id?: string; violation_count?: number }
        supabase
          .from('reliance_violations')
          .update({ violation_count: (row.violation_count ?? 0) + 1 })
          .eq('id', row.id)
      }
    })

  // Update reliance compliance
  await updateRelianceCompliance({
    organizationId: params.organizationId,
    externalSystem: params.externalSystem,
    workflowName: params.workflowName,
  })
}

/**
 * SECTION 5: Update reliance compliance and check if escalation needed.
 */
async function updateRelianceCompliance(params: {
  organizationId: string
  externalSystem: string
  workflowName: string
}): Promise<void> {
  const supabase = await createClient()
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()

  // Count must_rely events
  const { data: mustRelyEvents } = await supabase
    .from('execution_events')
    .select('id')
    .eq('organization_id', params.organizationId)
    .eq('reliance_level', 'must_rely')
    .gte('event_timestamp', thirtyDaysAgo)

  const mustRelyCount = mustRelyEvents?.length ?? 0

  // Count counterfactual executions
  const { data: violations } = await supabase
    .from('reliance_violations')
    .select('violation_count')
    .eq('organization_id', params.organizationId)
    .eq('external_system', params.externalSystem)
    .eq('workflow_name', params.workflowName)
    .eq('violation_type', 'counterfactual_execution')
    .gte('created_at', thirtyDaysAgo)

  const counterfactualCount = violations?.reduce((sum, v: any) => sum + (v.violation_count ?? 1), 0) ?? 0

  // Compute compliance rate
  const complianceRate = mustRelyCount > 0 ? 1 - counterfactualCount / mustRelyCount : 1.0
  const shouldEscalate = complianceRate < 0.8 && mustRelyCount >= 5 // Escalate if <80% compliance and 5+ must_rely events

  // Update compliance record
  await supabase
    .from('reliance_compliance')
    .upsert(
      {
        organization_id: params.organizationId,
        external_system: params.externalSystem,
        workflow_name: params.workflowName,
        must_rely_events_count: mustRelyCount,
        counterfactual_executions_count: counterfactualCount,
        reliance_compliance_rate: Math.max(0, complianceRate),
        should_escalate_to_native_required: shouldEscalate,
        last_calculated_at: new Date().toISOString(),
      },
      {
        onConflict: 'organization_id,external_system,workflow_name',
      }
    )

  // Escalate to native_required if needed
  if (shouldEscalate) {
    await supabase
      .from('delegated_workflows')
      .update({ execution_mode: 'native_required' })
      .eq('organization_id', params.organizationId)
      .eq('external_system', params.externalSystem)
      .eq('workflow_name', params.workflowName)
  }
}

/**
 * SECTION 5: Check if workflow should be escalated to native_required.
 */
export async function shouldEscalateToNativeRequired(params: {
  organizationId: string
  externalSystem: string
  workflowName: string
}): Promise<boolean> {
  const supabase = await createClient()

  const { data: compliance } = await supabase
    .from('reliance_compliance')
    .select('should_escalate_to_native_required')
    .eq('organization_id', params.organizationId)
    .eq('external_system', params.externalSystem)
    .eq('workflow_name', params.workflowName)
    .single()

  return (compliance as any)?.should_escalate_to_native_required ?? false
}

/**
 * Get reliance level for execution event.
 */
export async function getRelianceLevel(executionEventId: string): Promise<RelianceLevel | null> {
  const supabase = await createClient()

  const { data } = await supabase
    .from('execution_events')
    .select('reliance_level')
    .eq('execution_event_id', executionEventId)
    .single()

  return (data as any)?.reliance_level ?? null
}

/**
 * Get reliance window expiration for execution event.
 */
export async function getRelianceWindow(executionEventId: string): Promise<Date | null> {
  const supabase = await createClient()

  const { data } = await supabase
    .from('execution_events')
    .select('reliance_window_expires_at')
    .eq('execution_event_id', executionEventId)
    .single()

  const expiresAt = (data as any)?.reliance_window_expires_at
  return expiresAt ? new Date(expiresAt) : null
}
