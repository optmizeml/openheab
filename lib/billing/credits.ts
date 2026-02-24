/**
 * Credits Model
 * 
 * PHASE 6: Credits-based billing (Free/Pro/Elite tiers)
 * Based on ownership, not usage
 */

import { createClient } from '@/lib/supabase/server'

export type PlanTier = 'FREE' | 'PRO' | 'ELITE'

export interface CreditsBalance {
  userId: string
  planTier: PlanTier
  credits: number
  monthlyCredits: number
  creditsUsed: number
  creditsRemaining: number
  resetDate: string // ISO date when credits reset
}

export interface CreditsTransaction {
  id: string
  userId: string
  amount: number // Positive = credit, negative = debit
  reason: string
  referenceId?: string // Goal ID, run ID, etc.
  createdAt: string
}

/**
 * Get user's credits balance
 */
export async function getCreditsBalance(userId: string): Promise<CreditsBalance> {
  const supabase = await createClient()

  // Get user plan
  const { data: subscription } = await supabase
    .from('user_subscriptions')
    .select('plan_id')
    .eq('user_id', userId)
    .single()

  const planTier = (subscription?.plan_id?.toUpperCase() || 'FREE') as PlanTier

  // Get credits ledger
  const { data: ledger } = await supabase
    .from('credits_ledger')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(100)

  // Calculate balance
  const totalCredits = ledger?.reduce((sum, entry) => sum + entry.amount, 0) || 0

  // Get monthly credits based on plan
  const monthlyCredits = getMonthlyCredits(planTier)

  // Calculate used credits this month
  const now = new Date()
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)
  const creditsUsedThisMonth = ledger
    ?.filter(entry => 
      entry.amount < 0 && 
      new Date(entry.created_at) >= startOfMonth
    )
    .reduce((sum, entry) => sum + Math.abs(entry.amount), 0) || 0

  // Calculate remaining
  const creditsRemaining = Math.max(0, monthlyCredits - creditsUsedThisMonth)

  // Next reset date (first of next month)
  const resetDate = new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString()

  return {
    userId,
    planTier,
    credits: totalCredits,
    monthlyCredits,
    creditsUsed: creditsUsedThisMonth,
    creditsRemaining,
    resetDate,
  }
}

/**
 * Deduct credits for an action
 */
export async function deductCredits(
  userId: string,
  amount: number,
  reason: string,
  referenceId?: string
): Promise<{ success: boolean; balance: CreditsBalance; error?: string }> {
  const supabase = await createClient()

  // Check balance
  const balance = await getCreditsBalance(userId)

  if (balance.creditsRemaining < amount) {
    return {
      success: false,
      balance,
      error: `Insufficient credits. You have ${balance.creditsRemaining} credits remaining.`,
    }
  }

  // Record transaction
  const { error } = await supabase
    .from('credits_ledger')
    .insert({
      user_id: userId,
      amount: -amount, // Negative = debit
      reason,
      reference_id: referenceId,
      created_at: new Date().toISOString(),
    })

  if (error) {
    return {
      success: false,
      balance,
      error: error.message,
    }
  }

  // Get updated balance
  const updatedBalance = await getCreditsBalance(userId)

  return {
    success: true,
    balance: updatedBalance,
  }
}

/**
 * Add credits (for referrals, rewards, etc.)
 */
export async function addCredits(
  userId: string,
  amount: number,
  reason: string,
  referenceId?: string
): Promise<CreditsBalance> {
  const supabase = await createClient()

  await supabase
    .from('credits_ledger')
    .insert({
      user_id: userId,
      amount, // Positive = credit
      reason,
      reference_id: referenceId,
      created_at: new Date().toISOString(),
    })

  return await getCreditsBalance(userId)
}

/**
 * Get monthly credits for plan tier
 */
function getMonthlyCredits(planTier: PlanTier): number {
  switch (planTier) {
    case 'FREE':
      return 100 // 100 credits/month
    case 'PRO':
      return 1000 // 1000 credits/month
    case 'ELITE':
      return 10000 // 10000 credits/month
    default:
      return 100
  }
}

/**
 * Get credits cost for action type
 */
export function getCreditsCost(actionType: string): number {
  // Credits based on action complexity/risk
  const costs: Record<string, number> = {
    'email.send': 5,
    'phone.call': 20,
    'social.post': 10,
    'social.dm': 10,
    'calendar.create_event': 3,
    'browser.submit': 15,
    'file.upload': 2,
    'content.generate': 1,
    'plan.generate': 2,
    'connector.send': 10,
  }

  return costs[actionType] ?? 1 // Default 1 credit
}
