/**
 * EXECUTION BUDGETS — Per-org cost controls and quotas
 */

import { createServiceClient } from '@/lib/supabase/service'

export interface ExecutionBudget {
  max_actions_per_hour: number
  max_actions_per_day: number
  max_failures_per_hour: number
  max_sidecar_runs_per_hour: number
  max_runtime_runs_per_hour: number
}

const DEFAULT_BUDGET: ExecutionBudget = {
  max_actions_per_hour: 30,
  max_actions_per_day: 500,
  max_failures_per_hour: 100,
  max_sidecar_runs_per_hour: 50,
  max_runtime_runs_per_hour: 20,
}

/**
 * Get execution budget for org (with defaults)
 */
export async function getExecutionBudget(
  supabase: ReturnType<typeof createServiceClient>,
  organizationId: string
): Promise<ExecutionBudget> {
  const { data: budget } = await supabase
    .from('org_execution_budgets')
    .select('*')
    .eq('organization_id', organizationId)
    .maybeSingle()

  if (budget) {
    return {
      max_actions_per_hour: budget.max_actions_per_hour || DEFAULT_BUDGET.max_actions_per_hour,
      max_actions_per_day: budget.max_actions_per_day || DEFAULT_BUDGET.max_actions_per_day,
      max_failures_per_hour: budget.max_failures_per_hour || DEFAULT_BUDGET.max_failures_per_hour,
      max_sidecar_runs_per_hour: budget.max_sidecar_runs_per_hour || DEFAULT_BUDGET.max_sidecar_runs_per_hour,
      max_runtime_runs_per_hour: budget.max_runtime_runs_per_hour || DEFAULT_BUDGET.max_runtime_runs_per_hour,
    }
  }

  return DEFAULT_BUDGET
}

/**
 * Check if budget exceeded for metric type
 */
export async function checkBudgetExceeded(
  supabase: ReturnType<typeof createServiceClient>,
  organizationId: string,
  metricType: 'actions_per_hour' | 'actions_per_day' | 'failures_per_hour' | 'sidecar_runs_per_hour' | 'runtime_runs_per_hour'
): Promise<{ exceeded: boolean; current: number; limit: number }> {
  const budget = await getExecutionBudget(supabase, organizationId)
  
  let limit = 0
  let current = 0
  const now = new Date()
  
  if (metricType === 'actions_per_hour') {
    limit = budget.max_actions_per_hour
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000)
    const { count } = await supabase
      .from('connector_execution_queue')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .gte('created_at', oneHourAgo.toISOString())
    current = count || 0
  } else if (metricType === 'actions_per_day') {
    limit = budget.max_actions_per_day
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000)
    const { count } = await supabase
      .from('connector_execution_queue')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .gte('created_at', oneDayAgo.toISOString())
    current = count || 0
  } else if (metricType === 'failures_per_hour') {
    limit = budget.max_failures_per_hour
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000)
    const { count } = await supabase
      .from('connector_execution_queue')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('status', 'failed')
      .gte('created_at', oneHourAgo.toISOString())
    current = count || 0
  } else if (metricType === 'sidecar_runs_per_hour') {
    limit = budget.max_sidecar_runs_per_hour
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000)
    const { count } = await supabase
      .from('execution_feed_events')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('source_type', 'sidecar')
      .gte('created_at', oneHourAgo.toISOString())
    current = count || 0
  } else if (metricType === 'runtime_runs_per_hour') {
    limit = budget.max_runtime_runs_per_hour
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000)
    const { count } = await supabase
      .from('execution_runs')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('plane', 'runtime_node')
      .gte('created_at', oneHourAgo.toISOString())
    current = count || 0
  }
  
  return {
    exceeded: current >= limit,
    current,
    limit,
  }
}
