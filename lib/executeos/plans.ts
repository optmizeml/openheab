/**
 * User Plans and Execution Caps
 * Manages plan tiers and enforces execution limits
 */

import { createClient } from '@/lib/supabase/server'

export type PlanTier = 'FREE' | 'PRO' | 'ELITE'

export interface UserPlan {
  planTier: PlanTier
  dailyEmailCap: number
  dailyExecCap: number
}

export interface DailyExecutionCount {
  emailCount: number
  execCount: number
}

/**
 * Get user's plan (defaults to FREE if not set)
 */
export async function getUserPlan(userId: string): Promise<UserPlan> {
  const supabase = await createClient()

  // Call RPC function to get or create plan
  const { data, error } = await supabase.rpc('get_user_plan', {
    p_user_id: userId,
  })

  if (error || !data || data.length === 0) {
    // Default to FREE plan
    return {
      planTier: 'FREE',
      dailyEmailCap: 10,
      dailyExecCap: 5,
    }
  }

  const plan = data[0]
  return {
    planTier: plan.plan_tier as PlanTier,
    dailyEmailCap: plan.daily_email_cap,
    dailyExecCap: plan.daily_exec_cap,
  }
}

/**
 * Get today's execution counts for user
 */
export async function getDailyExecutionCount(
  userId: string,
  date: Date = new Date()
): Promise<DailyExecutionCount> {
  const supabase = await createClient()

  const dateStr = date.toISOString().split('T')[0] // YYYY-MM-DD

  const { data, error } = await supabase.rpc('get_daily_execution_count', {
    p_user_id: userId,
    p_date: dateStr,
  })

  if (error || !data || data.length === 0) {
    return {
      emailCount: 0,
      execCount: 0,
    }
  }

  const count = data[0]
  return {
    emailCount: count.email_count || 0,
    execCount: count.exec_count || 0,
  }
}

/**
 * Check if user can execute email action
 */
export async function canExecuteEmail(userId: string): Promise<{
  allowed: boolean
  plan: UserPlan
  current: DailyExecutionCount
  reason?: string
}> {
  const plan = await getUserPlan(userId)
  const current = await getDailyExecutionCount(userId)

  if (current.emailCount >= plan.dailyEmailCap) {
    return {
      allowed: false,
      plan,
      current,
      reason: `Daily email cap reached (${current.emailCount}/${plan.dailyEmailCap}). Upgrade to continue.`,
    }
  }

  return {
    allowed: true,
    plan,
    current,
  }
}

/**
 * Check if user can execute action
 */
export async function canExecuteAction(userId: string): Promise<{
  allowed: boolean
  plan: UserPlan
  current: DailyExecutionCount
  reason?: string
}> {
  const plan = await getUserPlan(userId)
  const current = await getDailyExecutionCount(userId)

  if (current.execCount >= plan.dailyExecCap) {
    return {
      allowed: false,
      plan,
      current,
      reason: `Daily execution cap reached (${current.execCount}/${plan.dailyExecCap}). Upgrade to continue.`,
    }
  }

  return {
    allowed: true,
    plan,
    current,
  }
}

/**
 * Increment email count (called after successful email send)
 */
export async function incrementEmailCount(userId: string): Promise<number> {
  const supabase = await createClient()
  const dateStr = new Date().toISOString().split('T')[0]

  const { data, error } = await supabase.rpc('increment_email_count', {
    p_user_id: userId,
    p_date: dateStr,
  })

  if (error) {
    console.error('Error incrementing email count:', error)
    return 0
  }

  return data || 0
}

/**
 * Increment exec count (called after successful action execution)
 */
export async function incrementExecCount(userId: string): Promise<number> {
  const supabase = await createClient()
  const dateStr = new Date().toISOString().split('T')[0]

  const { data, error } = await supabase.rpc('increment_exec_count', {
    p_user_id: userId,
    p_date: dateStr,
  })

  if (error) {
    console.error('Error incrementing exec count:', error)
    return 0
  }

  return data || 0
}

/**
 * Update user plan tier (called by Stripe webhook)
 */
export async function updateUserPlan(
  userId: string,
  planTier: PlanTier
): Promise<void> {
  const supabase = await createClient()

  // Determine caps based on tier
  let dailyEmailCap: number
  let dailyExecCap: number

  switch (planTier) {
    case 'PRO':
      dailyEmailCap = 100
      dailyExecCap = 50
      break
    case 'ELITE':
      dailyEmailCap = 1000
      dailyExecCap = 500
      break
    case 'FREE':
    default:
      dailyEmailCap = 10
      dailyExecCap = 5
      break
  }

  // Upsert user plan
  await supabase
    .from('user_plans')
    .upsert(
      {
        user_id: userId,
        plan_tier: planTier,
        daily_email_cap: dailyEmailCap,
        daily_exec_cap: dailyExecCap,
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: 'user_id',
      }
    )
}
