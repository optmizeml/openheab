/**
 * PHASE 7: Plans Management
 * Single source of truth: reads from user_subscriptions; plan_id normalized via plan-entitlements.
 */

import { createClient } from '@/lib/supabase/server'
import { toPlanId, type PlanId } from './plan-entitlements'

export type PlanTier = PlanId

export interface UserPlan {
  userId: string
  tier: PlanTier
  subscriptionId?: string
  stripeCustomerId?: string
  status: 'active' | 'trialing' | 'past_due' | 'canceled'
  currentPeriodStart?: string
  currentPeriodEnd?: string
  cancelAtPeriodEnd: boolean
}

/**
 * Get user's current plan from user_subscriptions. Defaults to FREE if missing.
 */
export async function getUserPlan(userId: string): Promise<UserPlan> {
  const supabase = await createClient()

  const { data: subscription } = await supabase
    .from('user_subscriptions')
    .select('plan_id, stripe_subscription_id, stripe_customer_id, status, current_period_start, current_period_end, cancel_at_period_end')
    .eq('user_id', userId)
    .single()

  if (!subscription) {
    return {
      userId,
      tier: 'FREE',
      status: 'active',
      cancelAtPeriodEnd: false,
    }
  }

  const tier = toPlanId(subscription.plan_id) as PlanTier

  return {
    userId,
    tier,
    subscriptionId: subscription.stripe_subscription_id,
    stripeCustomerId: subscription.stripe_customer_id,
    status: (subscription.status || 'active') as UserPlan['status'],
    currentPeriodStart: subscription.current_period_start,
    currentPeriodEnd: subscription.current_period_end,
    cancelAtPeriodEnd: subscription.cancel_at_period_end || false,
  }
}

/**
 * Check if user can perform action based on plan
 */
export async function canPerformAction(
  userId: string,
  actionType: string
): Promise<{ allowed: boolean; reason?: string; upgradeRequired?: boolean }> {
  const plan = await getUserPlan(userId)
  
  // Check plan-specific restrictions
  switch (plan.tier) {
    case 'FREE':
      // Free tier has strict limits
      if (actionType.includes('email.send')) {
        // Check daily email limit
        const supabase = await createClient()
        const today = new Date()
        today.setHours(0, 0, 0, 0)
        
        const { count } = await supabase
          .from('execution_actions')
          .select('*', { count: 'exact', head: true })
          .eq('user_id', userId)
          .eq('action_type', 'email.send')
          .gte('created_at', today.toISOString())
        
        if ((count || 0) >= 10) {
          return {
            allowed: false,
            reason: 'Free plan limit: 10 emails/day. Upgrade to PRO for 100 emails/day.',
            upgradeRequired: true,
          }
        }
      }
      break
    
    case 'PRO':
      // PRO tier has higher limits
      if (actionType.includes('email.send')) {
        const supabase = await createClient()
        const today = new Date()
        today.setHours(0, 0, 0, 0)
        
        const { count } = await supabase
          .from('execution_actions')
          .select('*', { count: 'exact', head: true })
          .eq('user_id', userId)
          .eq('action_type', 'email.send')
          .gte('created_at', today.toISOString())
        
        if ((count || 0) >= 100) {
          return {
            allowed: false,
            reason: 'PRO plan limit: 100 emails/day. Upgrade to ELITE for unlimited.',
            upgradeRequired: true,
          }
        }
      }
      break
    
    case 'ELITE':
      // ELITE tier has no limits
      return { allowed: true }
  }
  
  return { allowed: true }
}
