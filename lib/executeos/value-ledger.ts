/**
 * EXECUTIONOS — VALUE LEDGER
 * 
 * Aggregates value from OutcomeValue and UsageEvent
 * Calculates time saved, money saved, actions handled, issues prevented
 */

import { createClient } from '@/lib/supabase/server'

export interface ValueLedgerData {
  lifetime: {
    timeSavedHours: number
    moneySaved: number
    actionsHandled: number
    issuesPrevented: number
  }
  last30Days: {
    timeSavedHours: number
    moneySaved: number
    actionsHandled: number
    issuesPrevented: number
  }
  breakdown: {
    moneySaved: Array<{
      type: string
      amount: number
      count: number
      explanation: string
    }>
    timeSaved: Array<{
      type: string
      hours: number
      count: number
      explanation: string
    }>
    actionsHandled: Array<{
      type: string
      count: number
    }>
  }
}

/**
 * Calculate value ledger for a user
 */
export async function calculateValueLedger(userId: string): Promise<ValueLedgerData> {
  const supabase = await createClient()
  
  const thirtyDaysAgo = new Date()
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
  
  // Get all outcome values (money saved) - try both table name formats
  let allOutcomes: any[] = []
  let recentOutcomes: any[] = []
  
  try {
    const result1 = await supabase.from('OutcomeValue').select('*').eq('userId', userId)
    if (result1.data) {
      allOutcomes = result1.data
    }
  } catch {
    try {
      const result2 = await supabase.from('outcome_value').select('*').eq('user_id', userId)
      if (result2.data) {
        allOutcomes = result2.data
      }
    } catch {
      // Table doesn't exist yet, that's okay
    }
  }
  
  try {
    const result1 = await supabase.from('OutcomeValue').select('*').eq('userId', userId).gte('createdAt', thirtyDaysAgo.toISOString())
    if (result1.data) {
      recentOutcomes = result1.data
    }
  } catch {
    try {
      const result2 = await supabase.from('outcome_value').select('*').eq('user_id', userId).gte('created_at', thirtyDaysAgo.toISOString())
      if (result2.data) {
        recentOutcomes = result2.data
      }
    } catch {
      // Table doesn't exist yet
    }
  }
  
  // Get usage events (actions handled, time saved) - try both table name formats
  let allUsageEvents: any[] = []
  let recentUsageEvents: any[] = []
  
  try {
    const result1 = await supabase.from('UsageEvent').select('*').eq('userId', userId)
    if (result1.data) {
      allUsageEvents = result1.data
    }
  } catch {
    try {
      const result2 = await supabase.from('usage_event').select('*').eq('user_id', userId)
      if (result2.data) {
        allUsageEvents = result2.data
      }
    } catch {
      // Table doesn't exist yet
    }
  }
  
  try {
    const result1 = await supabase.from('UsageEvent').select('*').eq('userId', userId).gte('createdAt', thirtyDaysAgo.toISOString())
    if (result1.data) {
      recentUsageEvents = result1.data
    }
  } catch {
    try {
      const result2 = await supabase.from('usage_event').select('*').eq('user_id', userId).gte('created_at', thirtyDaysAgo.toISOString())
      if (result2.data) {
        recentUsageEvents = result2.data
      }
    } catch {
      // Table doesn't exist yet
    }
  }
  
  // Calculate money saved (handle both field name formats)
  const lifetimeMoney = allOutcomes.reduce((sum, ov) => {
    const value = ov.estimatedValue || ov.estimated_value || 0
    const type = ov.type || ''
    if (type === 'cancel_subscription' || type === 'recovered_payment') {
      return sum + value
    }
    return sum
  }, 0)
  
  const recentMoney = recentOutcomes.reduce((sum, ov) => {
    const value = ov.estimatedValue || ov.estimated_value || 0
    const type = ov.type || ''
    if (type === 'cancel_subscription' || type === 'recovered_payment') {
      return sum + value
    }
    return sum
  }, 0)
  
  // Calculate time saved (from support_ticket and other time-based outcomes)
  const lifetimeTimeHours = allOutcomes.reduce((sum, ov) => {
    const value = ov.estimatedValue || ov.estimated_value || 0
    const type = ov.type || ''
    if (type === 'support_ticket') {
      // Default $20/hour for support time
      return sum + (value / 20)
    }
    return sum
  }, 0)
  
  const recentTimeHours = recentOutcomes.reduce((sum, ov) => {
    const value = ov.estimatedValue || ov.estimated_value || 0
    const type = ov.type || ''
    if (type === 'support_ticket') {
      return sum + (value / 20)
    }
    return sum
  }, 0)
  
  // Add execution time saved (from usage events)
  const executionTimeMs = allUsageEvents
    .filter(e => (e.type || '') === 'execution_time_ms')
    .reduce((sum, e) => sum + (e.quantity || 0), 0)
  const lifetimeTimeFromExecution = executionTimeMs / (1000 * 60 * 60) // Convert ms to hours
  
  const recentExecutionTimeMs = recentUsageEvents
    .filter(e => (e.type || '') === 'execution_time_ms')
    .reduce((sum, e) => sum + (e.quantity || 0), 0)
  const recentTimeFromExecution = recentExecutionTimeMs / (1000 * 60 * 60)
  
  // Count actions handled (completed runs)
  const { count: lifetimeActions } = await supabase
    .from('execution_runs')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('status', 'completed')
  
  const { count: recentActions } = await supabase
    .from('execution_runs')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('status', 'completed')
    .gte('created_at', thirtyDaysAgo.toISOString())
  
  // Count issues prevented (failed runs that were recovered, or prevented charges)
  const { count: lifetimeIssues } = await supabase
    .from('execution_runs')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .in('status', ['completed', 'recovered'])
  
  const { count: recentIssues } = await supabase
    .from('execution_runs')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .in('status', ['completed', 'recovered'])
    .gte('created_at', thirtyDaysAgo.toISOString())
  
  // Build breakdown
  const moneyBreakdown = new Map<string, { amount: number; count: number }>()
  for (const ov of allOutcomes) {
    const value = ov.estimatedValue || ov.estimated_value || 0
    const type = ov.type || ''
    if (type === 'cancel_subscription' || type === 'recovered_payment') {
      const existing = moneyBreakdown.get(type) || { amount: 0, count: 0 }
      moneyBreakdown.set(type, {
        amount: existing.amount + value,
        count: existing.count + 1,
      })
    }
  }
  
  const timeBreakdown = new Map<string, { hours: number; count: number }>()
  for (const ov of allOutcomes) {
    const value = ov.estimatedValue || ov.estimated_value || 0
    const type = ov.type || ''
    if (type === 'support_ticket') {
      const existing = timeBreakdown.get(type) || { hours: 0, count: 0 }
      timeBreakdown.set(type, {
        hours: existing.hours + (value / 20),
        count: existing.count + 1,
      })
    }
  }
  
  return {
    lifetime: {
      timeSavedHours: lifetimeTimeHours + lifetimeTimeFromExecution,
      moneySaved: lifetimeMoney,
      actionsHandled: lifetimeActions || 0,
      issuesPrevented: lifetimeIssues || 0,
    },
    last30Days: {
      timeSavedHours: recentTimeHours + recentTimeFromExecution,
      moneySaved: recentMoney,
      actionsHandled: recentActions || 0,
      issuesPrevented: recentIssues || 0,
    },
    breakdown: {
      moneySaved: Array.from(moneyBreakdown.entries()).map(([type, data]) => ({
        type,
        amount: data.amount,
        count: data.count,
        explanation: getMoneyExplanation(type, data.amount, data.count),
      })),
      timeSaved: Array.from(timeBreakdown.entries()).map(([type, data]) => ({
        type,
        hours: data.hours,
        count: data.count,
        explanation: getTimeExplanation(type, data.hours, data.count),
      })),
      actionsHandled: [
        {
          type: 'completed_runs',
          count: lifetimeActions || 0,
        },
      ],
    },
  }
}

/**
 * PHASE 2: Generate explanation for money saved
 */
function getMoneyExplanation(type: string, amount: number, count: number): string {
  if (type === 'cancel_subscription') {
    return `Based on ${count} cancelled subscription${count !== 1 ? 's' : ''} (${formatCurrency(amount)} total)`
  }
  if (type === 'recovered_payment') {
    return `Based on ${count} recovered payment${count !== 1 ? 's' : ''} (${formatCurrency(amount)} total)`
  }
  return `Based on ${count} outcome${count !== 1 ? 's' : ''}`
}

/**
 * PHASE 2: Generate explanation for time saved
 */
function getTimeExplanation(type: string, hours: number, count: number): string {
  if (type === 'support_ticket') {
    return `Based on ${count} support ticket${count !== 1 ? 's' : ''} handled automatically (${hours.toFixed(1)} hours at $20/hour)`
  }
  return `Based on ${count} automated task${count !== 1 ? 's' : ''}`
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount)
}
