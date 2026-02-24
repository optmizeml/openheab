/**
 * Execution Error Budget System (SLO Discipline)
 * 
 * Tracks error budgets and automatically disables execution when SLO is breached.
 */

import { createServiceClient } from '@/lib/supabase/service'

const DEFAULT_SLO_TARGET = 0.995 // 99.5% success rate
const PERIOD_DURATION_MS = 7 * 24 * 60 * 60 * 1000 // 7 days

/**
 * Record execution outcome for error budget tracking.
 */
export async function recordExecutionOutcome(
  orgId: string,
  success: boolean
): Promise<void> {
  const supabase = createServiceClient()
  const now = new Date()
  const periodStart = new Date(now.getTime() - (now.getTime() % PERIOD_DURATION_MS))
  const periodEnd = new Date(periodStart.getTime() + PERIOD_DURATION_MS)

  // Get or create budget record
  const { data: existing } = await supabase
    .from('execution_error_budgets')
    .select('id, total_executions, failed_executions, error_budget_remaining, slo_target')
    .eq('organization_id', orgId)
    .eq('period_start', periodStart.toISOString())
    .maybeSingle()

  const sloTarget = existing?.slo_target ?? DEFAULT_SLO_TARGET
  const totalExecutions = (existing?.total_executions ?? 0) + 1
  const failedExecutions = (existing?.failed_executions ?? 0) + (success ? 0 : 1)
  const failureRate = totalExecutions > 0 ? failedExecutions / totalExecutions : 0
  const errorBudgetRemaining = Math.max(0, 1 - (failureRate / (1 - sloTarget)))

  if (existing) {
    await supabase
      .from('execution_error_budgets')
      .update({
        total_executions: totalExecutions,
        failed_executions: failedExecutions,
        error_budget_remaining: errorBudgetRemaining,
        updated_at: now.toISOString(),
      })
      .eq('id', existing.id)
  } else {
    await supabase.from('execution_error_budgets').insert({
      organization_id: orgId,
      period_start: periodStart.toISOString(),
      period_end: periodEnd.toISOString(),
      total_executions: totalExecutions,
      failed_executions: failedExecutions,
      error_budget_remaining: errorBudgetRemaining,
      slo_target: sloTarget,
    })
  }
}

/**
 * Get current error budget for organization.
 */
export async function getErrorBudget(orgId: string): Promise<{
  error_budget_remaining: number
  slo_target: number
  total_executions: number
  failed_executions: number
  failure_rate: number
} | null> {
  const supabase = createServiceClient()
  const now = new Date()
  const periodStart = new Date(now.getTime() - (now.getTime() % PERIOD_DURATION_MS))

  const { data } = await supabase
    .from('execution_error_budgets')
    .select('error_budget_remaining, slo_target, total_executions, failed_executions')
    .eq('organization_id', orgId)
    .eq('period_start', periodStart.toISOString())
    .maybeSingle()

  if (!data) {
    return null
  }

  const totalExecutions = data.total_executions ?? 0
  const failedExecutions = data.failed_executions ?? 0
  const failureRate = totalExecutions > 0 ? failedExecutions / totalExecutions : 0

  return {
    error_budget_remaining: data.error_budget_remaining ?? 1.0,
    slo_target: data.slo_target ?? DEFAULT_SLO_TARGET,
    total_executions: totalExecutions,
    failed_executions: failedExecutions,
    failure_rate: failureRate,
  }
}

/**
 * Check if execution is within SLO.
 * Returns false if error budget is exhausted.
 */
export async function isExecutionWithinSLO(orgId: string): Promise<boolean> {
  const budget = await getErrorBudget(orgId)
  if (!budget) {
    // No budget record → assume within SLO
    return true
  }

  // Check if error budget is exhausted
  return budget.error_budget_remaining > 0
}

/**
 * Check if SLO breach should disable autopilot.
 * If failure rate exceeds (1 - slo_target), autopilot should be disabled.
 */
export async function shouldDisableAutopilotForSLO(orgId: string): Promise<boolean> {
  const budget = await getErrorBudget(orgId)
  if (!budget) {
    return false
  }

  // If error budget exhausted, disable autopilot
  if (budget.error_budget_remaining <= 0) {
    return true
  }

  // If failure rate exceeds threshold, disable autopilot
  const threshold = 1 - budget.slo_target
  return budget.failure_rate > threshold
}
