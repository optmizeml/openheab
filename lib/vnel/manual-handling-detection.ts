/**
 * VNEL — Manual handling detection (Section 5).
 * If a delegated workflow exists and system performs action without delegation → operational_violation.
 */

import { createClient } from '@/lib/supabase/server'
import { createBypassViolation } from '@/lib/enforcement/violations'

/**
 * Check if (org, external_system, workflow_name) has a delegated workflow with execution_mode execute or enforce.
 */
export async function isWorkflowDelegated(
  organizationId: string | null,
  externalSystem: string,
  workflowName: string
): Promise<boolean> {
  if (!organizationId) return false
  const supabase = await createClient()
  const { data } = await supabase
    .from('delegated_workflows')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('external_system', externalSystem)
    .eq('workflow_name', workflowName)
    .in('execution_mode', ['execute', 'enforce'])
    .limit(1)
    .single()
  return !!data
}

/**
 * If workflow is delegated for this org and system performed action without delegation, record violation.
 * Call from pre-check when request would otherwise be allowed: deny and create violation.
 */
export async function detectManualHandling(params: {
  organizationId: string | null
  externalSystem: string
  workflowName: string
  subjectType: string
  subjectFingerprint: string
  intendedAction: string
}): Promise<{ isDelegated: boolean; violationId?: string }> {
  const delegated = await isWorkflowDelegated(
    params.organizationId,
    params.externalSystem,
    params.workflowName
  )
  if (!delegated) return { isDelegated: false }

  const violationId = await createBypassViolation({
    organizationId: params.organizationId ?? undefined,
    externalSystem: params.externalSystem,
    workflowName: params.workflowName,
    subjectType: params.subjectType,
    subjectFingerprint: params.subjectFingerprint,
    performedAction: params.intendedAction,
  })
  return { isDelegated: true, violationId }
}
