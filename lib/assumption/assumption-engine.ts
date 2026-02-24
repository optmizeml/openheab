/**
 * ASSUMPTION ENGINE — Network Default Behavior Layer
 * Makes it irrational for external systems to implement their own workflows.
 * ExecutionOS transitions from verifier to executor.
 */

import { createClient } from '@/lib/supabase/server'
import type { SettlementFinality } from '@/lib/ddl/behavior-headers'

/**
 * SECTION 1: Compute assumed_state from settlement finality.
 * true = external system may skip executing its own workflow
 * false = external system must still execute its workflow
 */
export function computeAssumedState(settlementFinality: SettlementFinality | null | undefined): boolean {
  return settlementFinality === 'irreversible'
}

/**
 * SECTION 3: Detect redundant execution violations.
 * If assumed_state = true AND external action still occurs → violation
 */
export async function detectRedundantExecution(params: {
  organizationId?: string
  externalSystem: string
  workflowName: string
  subjectType: string
  subjectFingerprint: string
  assumedState: boolean
  actionPerformed: string
}): Promise<void> {
  if (!params.assumedState) return // Only check when assumption exists

  const { recordOperationalViolation } = await import('@/lib/invariants/violations')
  await recordOperationalViolation({
    organizationId: params.organizationId,
    externalSystem: params.externalSystem,
    workflowName: params.workflowName,
    violationType: 'redundant_execution',
    violationReason: `External system performed ${params.actionPerformed} despite assumed_state=true (irreversible settlement)`,
    subjectType: params.subjectType,
    subjectFingerprint: params.subjectFingerprint,
    escalationLevel: 'gate_mode', // Escalate faster than bypass violations
  })

  // Increase escalation weight 2x by recording violation twice
  await recordOperationalViolation({
    organizationId: params.organizationId,
    externalSystem: params.externalSystem,
    workflowName: params.workflowName,
    violationType: 'redundant_execution',
    violationReason: `Duplicate violation record for 2x escalation weight`,
    subjectType: params.subjectType,
    subjectFingerprint: params.subjectFingerprint,
    escalationLevel: 'gate_mode',
  })
}

/**
 * SECTION 4: Check if workflow should upgrade to native mode.
 * Upgrade when:
 * - irreversible settlements > 30 in 7 days
 * - contradiction rate < 1%
 * - redundant executions detected
 * - fast_path usage high
 */
export async function shouldUpgradeToNative(params: {
  organizationId?: string
  externalSystem: string
  workflowName: string
}): Promise<boolean> {
  const supabase = await createClient()
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()

  // Get metrics
  const { data: metrics } = await supabase
    .from('workflow_assumption_metrics')
    .select('*')
    .eq('organization_id', params.organizationId ?? null)
    .eq('external_system', params.externalSystem)
    .eq('workflow_name', params.workflowName)
    .single()

  if (!metrics) return false

  const m = metrics as any
  const irreversibleCount = m.irreversible_settlements_7d ?? 0
  const contradictionRate = parseFloat(m.contradiction_rate_7d ?? 0)
  const redundantExecutions = m.redundant_executions_7d ?? 0
  const fastPathUsage = m.fast_path_usage_7d ?? 0

  // Upgrade criteria
  return (
    irreversibleCount > 30 ||
    (contradictionRate < 0.01 && irreversibleCount > 10) ||
    redundantExecutions > 0 ||
    fastPathUsage > 50
  )
}

/**
 * SECTION 5: Compute authority stage (advisory | blocking | native).
 */
export async function computeAuthorityStage(params: {
  organizationId?: string
  externalSystem: string
  workflowName: string
}): Promise<'advisory' | 'blocking' | 'native'> {
  const supabase = await createClient()
  
  // Check workflow compliance status
  if (params.organizationId) {
    const { data: compliance } = await supabase
      .from('workflow_compliance_status')
      .select('authority_stage')
      .eq('organization_id', params.organizationId)
      .eq('system', params.externalSystem)
      .eq('workflow_name', params.workflowName)
      .single()

    if (compliance && (compliance as any).authority_stage) {
      return (compliance as any).authority_stage as 'advisory' | 'blocking' | 'native'
    }
  }

  // Check if should upgrade to native
  const shouldUpgrade = await shouldUpgradeToNative(params)
  if (shouldUpgrade) return 'native'

  // Default: advisory
  return 'advisory'
}

/**
 * SECTION 6: Get predictive assumption if available.
 */
export async function getPredictiveAssumption(params: {
  organizationId?: string
  subjectType: string
  subjectFingerprint: string
}): Promise<{
  futureAssumedState: boolean
  effectiveAt: string | null
} | null> {
  const supabase = await createClient()
  const now = new Date().toISOString()

  const { data } = await supabase
    .from('predictive_assumptions')
    .select('future_assumed_state, effective_at')
    .eq('organization_id', params.organizationId ?? null)
    .eq('subject_type', params.subjectType)
    .eq('subject_fingerprint', params.subjectFingerprint)
    .eq('future_assumed_state', true)
    .gte('effective_at', now)
    .order('effective_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (!data) return null

  return {
    futureAssumedState: (data as any).future_assumed_state ?? false,
    effectiveAt: (data as any).effective_at ?? null,
  }
}

/**
 * SECTION 7: Estimate code eliminated by ExecutionOS adoption.
 */
export async function estimateCodeEliminated(params: {
  organizationId?: string
  externalSystem: string
  workflowName: string
}): Promise<number> {
  const supabase = await createClient()
  
  const { data } = await supabase
    .from('workflow_complexity_tracking')
    .select('code_eliminated_estimate')
    .eq('organization_id', params.organizationId ?? null)
    .eq('external_system', params.externalSystem)
    .eq('workflow_name', params.workflowName)
    .single()

  return (data as any)?.code_eliminated_estimate ?? 0
}

/**
 * SECTION 8: Create assumption liability binding.
 * When assumed_state = true, ExecutionOS is responsible for eventual state convergence.
 */
export async function createAssumptionLiabilityBinding(params: {
  settlementId?: string
  authoritativeStateId?: string
  organizationId?: string
  subjectType: string
  subjectFingerprint: string
  assumedState: boolean
  liabilityCoverageId?: string
}): Promise<void> {
  if (!params.assumedState) return // Only bind when assumption exists

  const supabase = await createClient()
  await supabase.from('assumption_liability_bindings').insert({
    settlement_id: params.settlementId ?? null,
    authoritative_state_id: params.authoritativeStateId ?? null,
    organization_id: params.organizationId ?? null,
    subject_type: params.subjectType,
    subject_fingerprint: params.subjectFingerprint,
    assumed_state: true,
    liability_coverage_id: params.liabilityCoverageId ?? null,
  })
}
