/**
 * PHASE 7: Usage Governor
 * 
 * Server-side enforcement for:
 * - Subscription limits
 * - Credits usage
 * - Cost preview before expensive actions
 * - Transparent usage meter
 */

import { createClient } from '@/lib/supabase/server'
import { getCreditsBalance, deductCredits, getCreditsCost } from './credits'
import { getUserPlan } from './plans'

export interface UsageCheck {
  allowed: boolean
  reason?: string
  creditsRequired?: number
  creditsRemaining?: number
  costPreview?: {
    credits: number
    estimatedCost?: number // in dollars
  }
  upgradeRequired?: boolean
  upgradePlan?: 'PRO' | 'ELITE'
}

export interface UsageMeter {
  userId: string
  planTier: 'FREE' | 'PRO' | 'ELITE'
  credits: {
    total: number
    used: number
    remaining: number
    resetDate: string
  }
  actions: {
    today: number
    thisMonth: number
    limit?: number
  }
  executions: {
    today: number
    thisMonth: number
    limit?: number
  }
}

/**
 * Check if action is allowed based on plan and credits
 */
export async function checkUsageAllowed(
  userId: string,
  actionType: string,
  options?: {
    previewOnly?: boolean // If true, don't deduct credits, just check
    skipCreditsCheck?: boolean // Skip credits check (for free actions)
  }
): Promise<UsageCheck> {
  const supabase = await createClient()
  
  // Get user plan
  const plan = await getUserPlan(userId)
  
  // Get credits balance
  const creditsBalance = await getCreditsBalance(userId)
  
  // Get credits cost for action
  const creditsCost = getCreditsCost(actionType)
  
  // Check if action requires credits
  if (!options?.skipCreditsCheck && creditsCost > 0) {
    // Check if user has enough credits
    if (creditsBalance.creditsRemaining < creditsCost) {
      return {
        allowed: false,
        reason: `Insufficient credits. You need ${creditsCost} credits but only have ${creditsBalance.creditsRemaining} remaining.`,
        creditsRequired: creditsCost,
        creditsRemaining: creditsBalance.creditsRemaining,
        upgradeRequired: plan.tier === 'FREE',
        upgradePlan: 'PRO',
        costPreview: {
          credits: creditsCost,
        },
      }
    }
  }
  
  // Check plan limits for actions
  const actionLimits = getPlanActionLimits(plan.tier)
  
  // Get today's action count
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  
  const { count: todayActions } = await supabase
    .from('execution_actions')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', today.toISOString())
  
  if (actionLimits.perDay && (todayActions || 0) >= actionLimits.perDay) {
    return {
      allowed: false,
      reason: `Daily action limit reached (${actionLimits.perDay} actions/day). Upgrade to increase limits.`,
      upgradeRequired: true,
      upgradePlan: plan.tier === 'FREE' ? 'PRO' : 'ELITE',
    }
  }
  
  // If preview only, return preview without deducting
  if (options?.previewOnly) {
    return {
      allowed: true,
      costPreview: {
        credits: creditsCost,
        estimatedCost: creditsCost > 0 ? creditsCost / 100 : 0, // Rough estimate: 1 credit = $0.01
      },
    }
  }
  
  // Deduct credits if not preview
  if (!options?.skipCreditsCheck && creditsCost > 0) {
    const deductResult = await deductCredits(
      userId,
      creditsCost,
      `Action: ${actionType}`,
      undefined // referenceId will be set by caller
    )
    
    if (!deductResult.success) {
      return {
        allowed: false,
        reason: deductResult.error || 'Failed to deduct credits',
        creditsRequired: creditsCost,
        creditsRemaining: deductResult.balance.creditsRemaining,
      }
    }
  }
  
  return {
    allowed: true,
    creditsRequired: creditsCost,
    creditsRemaining: creditsBalance.creditsRemaining - creditsCost,
  }
}

/**
 * Get usage meter for user
 */
export async function getUsageMeter(userId: string): Promise<UsageMeter> {
  const supabase = await createClient()
  
  const plan = await getUserPlan(userId)
  const creditsBalance = await getCreditsBalance(userId)
  
  // Get today's date range
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const tomorrow = new Date(today)
  tomorrow.setDate(tomorrow.getDate() + 1)
  
  // Get this month's date range
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1)
  const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 1)
  
  // Get action counts
  const { count: todayActions } = await supabase
    .from('execution_actions')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', today.toISOString())
    .lt('created_at', tomorrow.toISOString())
  
  const { count: monthActions } = await supabase
    .from('execution_actions')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', monthStart.toISOString())
    .lt('created_at', monthEnd.toISOString())
  
  // Get execution counts
  const { count: todayExecutions } = await supabase
    .from('execution_runs')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', today.toISOString())
    .lt('created_at', tomorrow.toISOString())
  
  const { count: monthExecutions } = await supabase
    .from('execution_runs')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', monthStart.toISOString())
    .lt('created_at', monthEnd.toISOString())
  
  const actionLimits = getPlanActionLimits(plan.tier)
  const executionLimits = getPlanExecutionLimits(plan.tier)
  
  return {
    userId,
    planTier: plan.tier,
    credits: {
      total: creditsBalance.credits,
      used: creditsBalance.creditsUsed,
      remaining: creditsBalance.creditsRemaining,
      resetDate: creditsBalance.resetDate,
    },
    actions: {
      today: todayActions || 0,
      thisMonth: monthActions || 0,
      limit: actionLimits.perDay,
    },
    executions: {
      today: todayExecutions || 0,
      thisMonth: monthExecutions || 0,
      limit: executionLimits.perDay,
    },
  }
}

/**
 * Get plan action limits
 */
function getPlanActionLimits(tier: 'FREE' | 'PRO' | 'ELITE'): {
  perDay?: number
  perMonth?: number
} {
  switch (tier) {
    case 'FREE':
      return { perDay: 10, perMonth: 100 }
    case 'PRO':
      return { perDay: 100, perMonth: 1000 }
    case 'ELITE':
      return { perDay: undefined, perMonth: undefined } // Unlimited
    default:
      return { perDay: 10, perMonth: 100 }
  }
}

/**
 * Get plan execution limits
 */
function getPlanExecutionLimits(tier: 'FREE' | 'PRO' | 'ELITE'): {
  perDay?: number
  perMonth?: number
} {
  switch (tier) {
    case 'FREE':
      return { perDay: 1, perMonth: 10 }
    case 'PRO':
      return { perDay: 10, perMonth: 100 }
    case 'ELITE':
      return { perDay: undefined, perMonth: undefined } // Unlimited
    default:
      return { perDay: 1, perMonth: 10 }
  }
}

/**
 * Get cost preview for action
 */
export async function getCostPreview(
  userId: string,
  actionType: string
): Promise<{
  credits: number
  estimatedCost: number
  creditsRemaining: number
  allowed: boolean
}> {
  const creditsCost = getCreditsCost(actionType)
  const creditsBalance = await getCreditsBalance(userId)
  
  return {
    credits: creditsCost,
    estimatedCost: creditsCost > 0 ? creditsCost / 100 : 0, // Rough estimate
    creditsRemaining: creditsBalance.creditsRemaining,
    allowed: creditsBalance.creditsRemaining >= creditsCost,
  }
}
