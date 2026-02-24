/**
 * ECONOMIC CONTROL ENGINE - Continuous Adjustment Engine
 * 
 * PHASE 4: Generate and execute adjustment plans
 */

import { createClient } from '@/lib/supabase/server'
import { getControlObjectives, calculateCurrentMetrics } from './control-objectives'
import { getLatestForecast } from './trajectory-forecast'
import { checkEconomicAuthority } from './authority-rules'

export type AdjustmentActionType = 
  | 'downgrade_service'
  | 'consolidate_vendor'
  | 'pre_negotiate_renewal'
  | 'change_payment_timing'
  | 'request_invoice_batching'
  | 'enforce_policy_auto'
  | 'cancel_unused'
  | 'optimize_subscription'

export interface AdjustmentPlan {
  id: string
  organizationId: string
  targetMetric: string
  reason: string
  expectedImpact: number
  status: 'pending' | 'executing' | 'completed' | 'cancelled'
  startedAt?: Date
  completedAt?: Date
  actualImpact?: number
  createdAt: Date
  updatedAt: Date
}

export interface AdjustmentAction {
  id: string
  adjustmentPlanId: string
  actionType: AdjustmentActionType
  actionDescription: string
  targetVendor?: string
  targetDomain?: string
  expectedSavings: number
  executionRunId?: string
  status: 'pending' | 'executing' | 'completed' | 'failed' | 'skipped'
  executedAt?: Date
  actualSavings?: number
}

/**
 * Generate adjustment plan based on objectives and forecast
 */
export async function generateAdjustmentPlan(organizationId: string): Promise<AdjustmentPlan | null> {
  const supabase = await createClient()

  // Check economic authority
  const authority = await checkEconomicAuthority(organizationId)
  if (authority === 'observe_only') {
    return null // Cannot generate plans
  }

  // Get objectives
  const objectives = await getControlObjectives(organizationId)
  const metrics = await calculateCurrentMetrics(organizationId)
  const forecast = await getLatestForecast(organizationId, '30d')

  if (!forecast) {
    return null // No forecast available
  }

  // Find objective with largest gap
  let targetObjective = objectives[0]
  let largestGap = 0

  for (const objective of objectives) {
    const currentValue = metrics[objective.metricName]
    const targetValue = objective.targetValue || (objective.objectiveType === 'minimize' ? 0 : 1)
    
    let gap = 0
    if (objective.objectiveType === 'minimize') {
      gap = currentValue - targetValue
    } else {
      gap = targetValue - currentValue
    }

    if (gap > largestGap) {
      largestGap = gap
      targetObjective = objective
    }
  }

  if (largestGap <= 0) {
    return null // No adjustment needed
  }

  // Generate actions to address gap
  const actions = await generateActionsForObjective(
    organizationId,
    targetObjective,
    metrics[targetObjective.metricName],
    forecast
  )

  if (actions.length === 0) {
    return null // No actions available
  }

  // Calculate expected impact
  const expectedImpact = actions.reduce((sum, a) => sum + a.expectedSavings, 0)

  // Create adjustment plan
  const { data: plan, error } = await supabase
    .from('adjustment_plans')
    .insert({
      organization_id: organizationId,
      target_metric: targetObjective.metricName,
      reason: `Optimize ${targetObjective.metricName} (current: ${metrics[targetObjective.metricName].toFixed(2)}, target: ${targetObjective.targetValue?.toFixed(2) || 'optimal'})`,
      expected_impact: expectedImpact,
      status: 'pending',
    })
    .select()
    .single()

  if (error || !plan) {
    throw new Error(`Failed to create adjustment plan: ${error?.message}`)
  }

  // Create actions
  for (const action of actions) {
    await supabase
      .from('adjustment_actions')
      .insert({
        adjustment_plan_id: plan.id,
        action_type: action.actionType,
        action_description: action.actionDescription,
        target_vendor: action.targetVendor,
        target_domain: action.targetDomain,
        expected_savings: action.expectedSavings,
        status: 'pending',
      })
  }

  return mapToAdjustmentPlan(plan)
}

/**
 * Generate actions for a specific objective
 */
async function generateActionsForObjective(
  organizationId: string,
  objective: any,
  currentValue: number,
  forecast: any
): Promise<Array<{
  actionType: AdjustmentActionType
  actionDescription: string
  targetVendor?: string
  targetDomain?: string
  expectedSavings: number
}>> {
  const supabase = await createClient()
  const actions: Array<{
    actionType: AdjustmentActionType
    actionDescription: string
    targetVendor?: string
    targetDomain?: string
    expectedSavings: number
  }> = []

  switch (objective.metricName) {
    case 'unexpected_spend':
      // Find unused subscriptions
      const { data: unusedSubscriptions } = await supabase
        .from('obligation_candidates')
        .select('domain')
        .eq('organization_id', organizationId)
        .eq('type', 'trial_ending')
        .eq('actionability_status', 'pending')

      for (const sub of unusedSubscriptions || []) {
        actions.push({
          actionType: 'cancel_unused',
          actionDescription: `Cancel unused subscription: ${sub.domain}`,
          targetDomain: sub.domain,
          expectedSavings: 50, // Estimated monthly savings
        })
      }
      break

    case 'unresolved_operations':
      // Enforce policy automatically to reduce operations
      actions.push({
        actionType: 'enforce_policy_auto',
        actionDescription: 'Enable automatic policy enforcement to reduce manual operations',
        expectedSavings: forecast.expectedManualWork * 0.3, // Estimate 30% reduction
      })
      break

    case 'manual_workload':
      // Pre-negotiate renewals to prevent issues
      const { data: upcomingRenewals } = await supabase
        .from('predicted_events')
        .select('domain')
        .eq('organization_id', organizationId)
        .eq('category', 'renewal')
        .eq('status', 'watching')
        .limit(5)

      for (const renewal of upcomingRenewals || []) {
        const domain = renewal.domain || 'unknown'
        actions.push({
          actionType: 'pre_negotiate_renewal',
          actionDescription: `Pre-negotiate renewal for ${domain}`,
          targetDomain: domain,
          expectedSavings: 20, // Estimated time savings
        })
      }
      break

    case 'guarantee_stability':
      // Request invoice batching to improve stability
      actions.push({
        actionType: 'request_invoice_batching',
        actionDescription: 'Request invoice batching to improve guarantee stability',
        expectedSavings: 10, // Estimated stability improvement
      })
      break
  }

  return actions
}

/**
 * Execute adjustment plan gradually
 */
export async function executeAdjustmentPlan(planId: string): Promise<void> {
  const supabase = await createClient()

  // Get plan
  const { data: plan } = await supabase
    .from('adjustment_plans')
    .select('*')
    .eq('id', planId)
    .single()

  if (!plan || plan.status !== 'pending') {
    return
  }

  // Check authority
  const authority = await checkEconomicAuthority(plan.organization_id)
  if (authority === 'observe_only' || authority === 'recommend') {
    return // Cannot execute
  }

  // Update plan status
  await supabase
    .from('adjustment_plans')
    .update({
      status: 'executing',
      started_at: new Date().toISOString(),
    })
    .eq('id', planId)

  // Get pending actions
  const { data: actions } = await supabase
    .from('adjustment_actions')
    .select('*')
    .eq('adjustment_plan_id', planId)
    .eq('status', 'pending')
    .order('expected_savings', { ascending: false }) // Execute highest impact first

  if (!actions || actions.length === 0) {
    return
  }

  // Execute actions gradually (one at a time, with delay)
  for (const action of actions) {
    await executeAdjustmentAction(action)
    // Small delay between actions
    await new Promise(resolve => setTimeout(resolve, 2000))
  }

  // Check if all actions completed
  const { data: remainingActions } = await supabase
    .from('adjustment_actions')
    .select('id')
    .eq('adjustment_plan_id', planId)
    .in('status', ['pending', 'executing'])
    .limit(1)
    .single()

  if (!remainingActions) {
    // All actions completed
    await supabase
      .from('adjustment_plans')
      .update({
        status: 'completed',
        completed_at: new Date().toISOString(),
      })
      .eq('id', planId)
  }
}

/**
 * Execute a single adjustment action
 */
async function executeAdjustmentAction(action: any): Promise<void> {
  const supabase = await createClient()

  // Update status to executing
  await supabase
    .from('adjustment_actions')
    .update({ status: 'executing' })
    .eq('id', action.id)

  try {
    // Get org user
    const { data: members } = await supabase
      .from('organization_members')
      .select('user_id')
      .eq('organization_id', action.adjustment_plans?.organization_id)
      .in('role', ['owner', 'admin'])
      .limit(1)
      .single()

    if (!members) {
      throw new Error('No org admin found')
    }

    const userId = members.user_id

    // Convert action to goal intent
    const intent = generateIntentFromAction(action)
    const goalType = inferGoalTypeFromAction(action.action_type)

    // Execute via execution engine
    const { executeGoal } = await import('@/lib/executeos/engine')
    const result = await executeGoal(userId, goalType as import('@/lib/executeos/engine').GoalType, {
      intent,
      domain: action.target_domain,
    })

    if (result.success) {
      await supabase
        .from('adjustment_actions')
        .update({
          status: 'completed',
          execution_run_id: result.runId,
          executed_at: new Date().toISOString(),
          actual_savings: action.expected_savings, // Would calculate actual
        })
        .eq('id', action.id)
    } else {
      await supabase
        .from('adjustment_actions')
        .update({ status: 'failed' })
        .eq('id', action.id)
    }
  } catch (error) {
    console.error('Failed to execute adjustment action:', error)
    await supabase
      .from('adjustment_actions')
      .update({ status: 'failed' })
      .eq('id', action.id)
  }
}

// Helper functions

function generateIntentFromAction(action: any): string {
  return action.action_description
}

function inferGoalTypeFromAction(actionType: string): string {
  const map: Record<string, string> = {
    downgrade_service: 'custom',
    consolidate_vendor: 'custom',
    pre_negotiate_renewal: 'review_subscription',
    change_payment_timing: 'update_payment_method',
    request_invoice_batching: 'custom',
    enforce_policy_auto: 'custom',
    cancel_unused: 'cancel_subscription',
    optimize_subscription: 'review_subscription',
  }
  return map[actionType] || 'custom'
}

function mapToAdjustmentPlan(row: any): AdjustmentPlan {
  return {
    id: row.id,
    organizationId: row.organization_id,
    targetMetric: row.target_metric,
    reason: row.reason,
    expectedImpact: parseFloat(row.expected_impact),
    status: row.status,
    startedAt: row.started_at ? new Date(row.started_at) : undefined,
    completedAt: row.completed_at ? new Date(row.completed_at) : undefined,
    actualImpact: row.actual_impact ? parseFloat(row.actual_impact) : undefined,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}
