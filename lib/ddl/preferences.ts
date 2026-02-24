/**
 * DDL — Operational preferences and adaptation tracking.
 */

import { createClient } from '@/lib/supabase/server'

export interface OperationalPreference {
  systemName: string
  workflowName: string
  prefersExecutionos: boolean
  degradeWithoutExecutionos: boolean
  blockOnContradiction: boolean
  fastPathOnSettlement: boolean
}

const DEFAULTS: OperationalPreference = {
  systemName: '',
  workflowName: '',
  prefersExecutionos: true,
  degradeWithoutExecutionos: true,
  blockOnContradiction: true,
  fastPathOnSettlement: true,
}

/**
 * Get operational preference for system + workflow. Returns defaults if no row.
 */
export async function getOperationalPreference(
  systemName: string,
  workflowName: string
): Promise<OperationalPreference> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('operational_preferences')
    .select('*')
    .eq('system_name', systemName)
    .eq('workflow_name', workflowName)
    .single()

  if (!data) {
    return { ...DEFAULTS, systemName, workflowName }
  }
  const r = data as any
  return {
    systemName: r.system_name,
    workflowName: r.workflow_name,
    prefersExecutionos: !!r.prefers_executionos,
    degradeWithoutExecutionos: !!r.degrade_without_executionos,
    blockOnContradiction: !!r.block_on_contradiction,
    fastPathOnSettlement: !!r.fast_path_on_settlement,
  }
}

/**
 * Record adaptation: increment fast_pathed or slow_pathed for system + workflow.
 */
export async function recordAdaptation(params: {
  systemName: string
  workflowName: string
  fastPath: boolean
}): Promise<void> {
  const supabase = await createClient()
  const now = new Date().toISOString()
  const { data: existing } = await supabase
    .from('system_adaptations')
    .select('id, executions_fast_pathed, executions_slow_pathed')
    .eq('system_name', params.systemName)
    .eq('workflow_name', params.workflowName)
    .single()

  const fast = (existing as any)?.executions_fast_pathed ?? 0
  const slow = (existing as any)?.executions_slow_pathed ?? 0

  await supabase
    .from('system_adaptations')
    .upsert(
      {
        system_name: params.systemName,
        workflow_name: params.workflowName,
        optimized_for_executionos: true,
        executions_fast_pathed: params.fastPath ? fast + 1 : fast,
        executions_slow_pathed: params.fastPath ? slow : slow + 1,
        last_seen_at: now,
        updated_at: now,
      },
      { onConflict: 'system_name,workflow_name' }
    )
}
