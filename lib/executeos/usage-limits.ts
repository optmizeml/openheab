/**
 * PHASE 3: Soft Limits & Usage Tracking
 * 
 * Tracks usage against plan limits and shows value-focused messaging
 */

import { createClient } from '@/lib/supabase/server'
import { calculateValueLedger } from './value-ledger'

export interface UsageLimitStatus {
  usagePercent: number
  limitReached: boolean
  message?: string
  valueGenerated?: number
  threshold: 'normal' | 'warning' | 'critical' | 'blocked'
}

/**
 * Check usage status for a user
 */
export async function checkUsageStatus(userId: string): Promise<UsageLimitStatus> {
  const supabase = await createClient()
  
  // Get user plan
  const { data: plan } = await supabase
    .from('user_plans')
    .select('*')
    .eq('user_id', userId)
    .single()
  
  if (!plan) {
    return {
      usagePercent: 0,
      limitReached: false,
      threshold: 'normal',
    }
  }
  
  // Get current month usage (execution time)
  const monthStart = new Date()
  monthStart.setDate(1)
  monthStart.setHours(0, 0, 0, 0)
  
  // Try both table name formats
  let usageEvents: any[] = []
  try {
    const result1 = await supabase.from('UsageEvent').select('quantity').eq('userId', userId).eq('type', 'execution_time_ms').gte('createdAt', monthStart.toISOString())
    if (result1.data) usageEvents = result1.data
  } catch {
    try {
      const result2 = await supabase.from('usage_event').select('quantity').eq('user_id', userId).eq('type', 'execution_time_ms').gte('created_at', monthStart.toISOString())
      if (result2.data) usageEvents = result2.data
    } catch {
      // Table doesn't exist yet
    }
  }
  
  const usedMs = usageEvents.reduce((sum, e) => sum + (e.quantity || 0), 0)
  
  // Assume plan has execution_budget_ms (convert from minutes if needed)
  const planBudgetMs = (plan.execution_budget || 0) * 60 * 1000 // Convert minutes to ms
  const usagePercent = planBudgetMs > 0 ? (usedMs / planBudgetMs) * 100 : 0
  
  // Get value generated for messaging
  const valueData = await calculateValueLedger(userId)
  const valueGenerated = valueData.lifetime.moneySaved
  
  let threshold: 'normal' | 'warning' | 'critical' | 'blocked' = 'normal'
  let message: string | undefined
  
  if (usagePercent >= 100) {
    threshold = 'blocked'
    message = `You've reached your monthly protection limit. We'll stop watching some accounts soon. Keep protection active to continue.`
  } else if (usagePercent >= 90) {
    threshold = 'critical'
    message = `You've used ${usagePercent.toFixed(0)}% of your monthly protection limit. We'll stop watching some accounts soon unless you keep protection active.`
  } else if (usagePercent >= 70) {
    threshold = 'warning'
    message = `You've used ${usagePercent.toFixed(0)}% of your monthly protection limit. We'll stop watching some accounts soon unless you keep protection active.`
  }
  
  return {
    usagePercent,
    limitReached: usagePercent >= 100,
    message,
    valueGenerated,
    threshold,
  }
}
