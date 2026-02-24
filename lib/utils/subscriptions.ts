// Subscription and plan utilities
// NOTE: Use resolveEntitlements from @/lib/utils/entitlements for single source of truth
import { createServiceClient } from '@/lib/supabase/service'
import { resolveEntitlements, getPlanLimits as getEntitlementsLimits } from '@/lib/utils/entitlements'

export interface SubscriptionPlan {
  id: string
  name: string
  description: string | null
  max_orchestrator_runs_per_day: number | null
  max_actions_per_run: number | null
  max_external_sends_per_run: number | null
  autopilot_mode_allowed: string[]
  stripe_price_id: string | null
}

export interface UserSubscription {
  id: string
  user_id: string
  plan_id: string
  stripe_customer_id: string | null
  stripe_subscription_id: string | null
  status: string
  current_period_start: string | null
  current_period_end: string | null
  cancel_at_period_end: boolean
}

/**
 * Get user's subscription plan
 */
export async function getUserSubscription(userId: string): Promise<{
  subscription: UserSubscription | null
  plan: SubscriptionPlan | null
}> {
  const supabase = createServiceClient()

  const { data: subscription } = await supabase
    .from('user_subscriptions')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'active')
    .single()

  if (!subscription) {
    // Return free plan as default
    const { data: freePlan } = await supabase
      .from('subscription_plans')
      .select('*')
      .eq('id', 'free')
      .single()

    return {
      subscription: null,
      plan: freePlan || null,
    }
  }

  const { data: plan } = await supabase
    .from('subscription_plans')
    .select('*')
    .eq('id', subscription.plan_id)
    .single()

  return {
    subscription,
    plan: plan || null,
  }
}

/**
 * Get plan limits for user (uses entitlements resolver - single source of truth)
 * @deprecated Use getEntitlementsLimits from @/lib/utils/entitlements directly
 */
export async function getPlanLimits(userId: string): Promise<{
  maxOrchestratorRunsPerDay: number | null
  maxActionsPerRun: number
  maxExternalSendsPerRun: number
  autopilotModesAllowed: string[]
}> {
  // Use entitlements resolver for consistent logic
  return await getEntitlementsLimits(userId)
}

/**
 * Check if user can run orchestrator today
 * Uses entitlements resolver for consistent plan limits
 */
export async function canRunOrchestrator(userId: string): Promise<{
  canRun: boolean
  reason?: string
  runsToday: number
  maxRuns: number
}> {
  const supabase = createServiceClient()
  // Use entitlements resolver (single source of truth)
  const { maxOrchestratorRunsPerDay } = await getEntitlementsLimits(userId)

  if (maxOrchestratorRunsPerDay === null) {
    // Unlimited
    return { canRun: true, runsToday: 0, maxRuns: Infinity }
  }

  // Get runs today
  const today = new Date().toISOString().split('T')[0]
  const { data: tracking } = await supabase
    .from('orchestrator_run_tracking')
    .select('runs_count')
    .eq('user_id', userId)
    .eq('run_date', today)
    .single()

  const runsToday = tracking?.runs_count || 0

  if (runsToday >= maxOrchestratorRunsPerDay) {
    return {
      canRun: false,
      reason: `Daily limit reached (${maxOrchestratorRunsPerDay} run${maxOrchestratorRunsPerDay > 1 ? 's' : ''}/day)`,
      runsToday,
      maxRuns: maxOrchestratorRunsPerDay,
    }
  }

  return {
    canRun: true,
    runsToday,
    maxRuns: maxOrchestratorRunsPerDay,
  }
}

/**
 * Increment orchestrator run count for today
 */
export async function incrementOrchestratorRun(userId: string): Promise<void> {
  const supabase = createServiceClient()
  const today = new Date().toISOString().split('T')[0]

  // Try RPC first
  const { error: rpcError } = await supabase.rpc('increment_orchestrator_run_count', {
    p_user_id: userId,
    p_run_date: today,
  })

  if (rpcError) {
    // Fallback to upsert
    await incrementOrchestratorRunFallback(userId)
  }
}

// Fallback function if RPC doesn't exist
export async function incrementOrchestratorRunFallback(userId: string): Promise<void> {
  const supabase = createServiceClient()
  const today = new Date().toISOString().split('T')[0]

  // Get current count
  const { data: tracking } = await supabase
    .from('orchestrator_run_tracking')
    .select('runs_count')
    .eq('user_id', userId)
    .eq('run_date', today)
    .single()

  if (tracking) {
    // Update
    await supabase
      .from('orchestrator_run_tracking')
      .update({ runs_count: tracking.runs_count + 1 })
      .eq('user_id', userId)
      .eq('run_date', today)
  } else {
    // Insert
    await supabase.from('orchestrator_run_tracking').insert({
      user_id: userId,
      run_date: today,
      runs_count: 1,
    })
  }
}

/**
 * Calculate autopilot score (% of day handled)
 */
export async function calculateAutopilotScore(userId: string, date: Date = new Date()): Promise<{
  score: number // 0-100
  totalActions: number
  completedActions: number
  needsUserActions: number
}> {
  const supabase = createServiceClient()
  const dayStart = new Date(date)
  dayStart.setHours(0, 0, 0, 0)
  const dayEnd = new Date(date)
  dayEnd.setHours(23, 59, 59, 999)

  const { data: actions } = await supabase
    .from('agent_actions')
    .select('status')
    .eq('user_id', userId)
    .gte('created_at', dayStart.toISOString())
    .lte('created_at', dayEnd.toISOString())

  const totalActions = actions?.length || 0
  const completedActions = actions?.filter(a => a.status === 'completed').length || 0
  const needsUserActions = actions?.filter(a => a.status === 'needs_user').length || 0

  const score = totalActions > 0 ? Math.round((completedActions / totalActions) * 100) : 0

  return {
    score,
    totalActions,
    completedActions,
    needsUserActions,
  }
}
