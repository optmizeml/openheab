// Single source of truth for user entitlements
import { createServiceClient } from '@/lib/supabase/service'

export interface UserEntitlements {
  planId: string // Original plan_id from subscription
  effectivePlanId: string // 'free' or 'pro' based on status
  maxRunsPerDay: number | null
  maxActionsPerRun: number
  maxSendsPerRun: number
  autopilotModes: string[]
  status: string // 'active' | 'trialing' | 'past_due' | 'unpaid' | 'canceled'
  isPro: boolean // Convenience flag
  periodEnd: string | null
  cancelAtPeriodEnd: boolean
}

/**
 * Resolve user entitlements (single source of truth)
 * Uses database function for consistent logic
 */
export async function resolveEntitlements(userId: string): Promise<UserEntitlements> {
  const supabase = createServiceClient()

  // Use database function for consistent entitlement resolution
  const { data, error } = await supabase.rpc('resolve_user_entitlements', {
    p_user_id: userId,
  })

  if (error || !data || data.length === 0) {
    // Fallback to free plan if function fails
    const { data: freePlan } = await supabase
      .from('subscription_plans')
      .select('*')
      .eq('id', 'free')
      .single()

    return {
      planId: 'free',
      effectivePlanId: 'free',
      maxRunsPerDay: freePlan?.max_orchestrator_runs_per_day ?? 1,
      maxActionsPerRun: freePlan?.max_actions_per_run ?? 10,
      maxSendsPerRun: freePlan?.max_external_sends_per_run ?? 3,
      autopilotModes: freePlan?.autopilot_mode_allowed || ['safe_autopilot'],
      status: 'active',
      isPro: false,
      periodEnd: null,
      cancelAtPeriodEnd: false,
    }
  }

  const result = data[0]

  // Get subscription details for period_end and cancel_at_period_end
  const { data: subscription } = await supabase
    .from('user_subscriptions')
    .select('current_period_end, cancel_at_period_end')
    .eq('user_id', userId)
    .single()

  return {
    planId: result.plan_id,
    effectivePlanId: result.effective_plan_id,
    maxRunsPerDay: result.max_runs_per_day,
    maxActionsPerRun: result.max_actions_per_run,
    maxSendsPerRun: result.max_sends_per_run,
    autopilotModes: result.autopilot_modes || [],
    status: result.status,
    isPro: result.effective_plan_id === 'pro',
    periodEnd: subscription?.current_period_end || null,
    cancelAtPeriodEnd: subscription?.cancel_at_period_end || false,
  }
}

/**
 * Get plan limits for user (uses entitlements resolver)
 */
export async function getPlanLimits(userId: string): Promise<{
  maxOrchestratorRunsPerDay: number | null
  maxActionsPerRun: number
  maxExternalSendsPerRun: number
  autopilotModesAllowed: string[]
}> {
  const entitlements = await resolveEntitlements(userId)

  return {
    maxOrchestratorRunsPerDay: entitlements.maxRunsPerDay,
    maxActionsPerRun: entitlements.maxActionsPerRun,
    maxExternalSendsPerRun: entitlements.maxSendsPerRun,
    autopilotModesAllowed: entitlements.autopilotModes,
  }
}
