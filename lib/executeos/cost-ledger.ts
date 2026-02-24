/**
 * Cost Ledger
 * 
 * PHASE 15 — MODEL ROUTER + COST INTELLIGENCE
 * 
 * Token/cost telemetry and budget management
 */

import { createClient } from '@/lib/supabase/server'

export type BudgetPolicy = 'strict' | 'moderate' | 'unlimited'

export interface CostUsage {
  model: string
  inputTokens: number
  outputTokens: number
  cost: number // in cents
  runId?: string
}

export interface BudgetStatus {
  userId: string
  policy: BudgetPolicy
  dailyLimit?: number // cents
  monthlyLimit?: number // cents
  dailySpent: number
  monthlySpent: number
  exceeded: boolean
}

export interface CostSummary {
  totalCost: number
  totalTokens: number
  modelBreakdown: Record<string, { cost: number; tokens: number; calls: number }>
  period: 'day' | 'week' | 'month'
}

/**
 * Record cost usage
 */
export async function recordCostUsage(
  userId: string,
  usage: CostUsage
): Promise<void> {
  const supabase = await createClient()

  try {
    await supabase.from('cost_ledger').insert({
      user_id: userId,
      model: usage.model,
      input_tokens: usage.inputTokens,
      output_tokens: usage.outputTokens,
      cost: usage.cost,
      run_id: usage.runId,
      created_at: new Date().toISOString(),
    })
  } catch (error) {
    console.warn('Failed to record cost usage:', error)
  }
}

/**
 * Get user budget policy
 */
export async function getUserBudgetPolicy(userId: string): Promise<BudgetPolicy> {
  const supabase = await createClient()

  try {
    const { data: user } = await supabase
      .from('user_preferences')
      .select('budget_policy')
      .eq('user_id', userId)
      .single()

    return (user?.budget_policy as BudgetPolicy) || 'moderate'
  } catch (error) {
    return 'moderate' // Default
  }
}

/**
 * Check if budget exceeded
 */
export async function checkBudgetExceeded(
  userId: string,
  policy: BudgetPolicy
): Promise<{ exceeded: boolean; reason?: string }> {
  if (policy === 'unlimited') {
    return { exceeded: false }
  }

  const budgetStatus = await getBudgetStatus(userId)

  if (policy === 'strict') {
    // Strict: 1000 cents ($10) daily, 10000 cents ($100) monthly
    if (budgetStatus.dailySpent >= 1000) {
      return { exceeded: true, reason: 'Daily budget exceeded ($10)' }
    }
    if (budgetStatus.monthlySpent >= 10000) {
      return { exceeded: true, reason: 'Monthly budget exceeded ($100)' }
    }
  } else if (policy === 'moderate') {
    // Moderate: 5000 cents ($50) daily, 50000 cents ($500) monthly
    if (budgetStatus.dailySpent >= 5000) {
      return { exceeded: true, reason: 'Daily budget exceeded ($50)' }
    }
    if (budgetStatus.monthlySpent >= 50000) {
      return { exceeded: true, reason: 'Monthly budget exceeded ($500)' }
    }
  }

  return { exceeded: false }
}

/**
 * Get budget status
 */
export async function getBudgetStatus(userId: string): Promise<BudgetStatus> {
  const supabase = await createClient()
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)

  try {
    // Get daily spending
    const { data: daily } = await supabase
      .from('cost_ledger')
      .select('cost')
      .eq('user_id', userId)
      .gte('created_at', today.toISOString())

    // Get monthly spending
    const { data: monthly } = await supabase
      .from('cost_ledger')
      .select('cost')
      .eq('user_id', userId)
      .gte('created_at', monthStart.toISOString())

    const dailySpent = daily?.reduce((sum, r) => sum + (r.cost || 0), 0) || 0
    const monthlySpent = monthly?.reduce((sum, r) => sum + (r.cost || 0), 0) || 0

    const policy = await getUserBudgetPolicy(userId)

    let dailyLimit: number | undefined
    let monthlyLimit: number | undefined

    if (policy === 'strict') {
      dailyLimit = 1000 // $10
      monthlyLimit = 10000 // $100
    } else if (policy === 'moderate') {
      dailyLimit = 5000 // $50
      monthlyLimit = 50000 // $500
    }

    const exceeded = (dailyLimit && dailySpent >= dailyLimit) || (monthlyLimit && monthlySpent >= monthlyLimit)

    return {
      userId,
      policy,
      dailyLimit,
      monthlyLimit,
      dailySpent,
      monthlySpent,
      exceeded: Boolean(exceeded),
    }
  } catch (error) {
    console.warn('Failed to get budget status:', error)
    return {
      userId,
      policy: 'moderate',
      dailySpent: 0,
      monthlySpent: 0,
      exceeded: false,
    }
  }
}

/**
 * Get cost summary
 */
export async function getCostSummary(
  userId: string,
  period: 'day' | 'week' | 'month' = 'month'
): Promise<CostSummary> {
  const supabase = await createClient()
  const now = new Date()
  let startDate: Date

  if (period === 'day') {
    startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  } else if (period === 'week') {
    startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
  } else {
    startDate = new Date(now.getFullYear(), now.getMonth(), 1)
  }

  try {
    const { data: usage } = await supabase
      .from('cost_ledger')
      .select('*')
      .eq('user_id', userId)
      .gte('created_at', startDate.toISOString())

    if (!usage || usage.length === 0) {
      return {
        totalCost: 0,
        totalTokens: 0,
        modelBreakdown: {},
        period,
      }
    }

    const totalCost = usage.reduce((sum, r) => sum + (r.cost || 0), 0)
    const totalTokens = usage.reduce((sum, r) => sum + (r.input_tokens || 0) + (r.output_tokens || 0), 0)

    const modelBreakdown: Record<string, { cost: number; tokens: number; calls: number }> = {}
    for (const record of usage) {
      const model = record.model || 'unknown'
      if (!modelBreakdown[model]) {
        modelBreakdown[model] = { cost: 0, tokens: 0, calls: 0 }
      }
      modelBreakdown[model].cost += record.cost || 0
      modelBreakdown[model].tokens += (record.input_tokens || 0) + (record.output_tokens || 0)
      modelBreakdown[model].calls += 1
    }

    return {
      totalCost,
      totalTokens,
      modelBreakdown,
      period,
    }
  } catch (error) {
    console.warn('Failed to get cost summary:', error)
    return {
      totalCost: 0,
      totalTokens: 0,
      modelBreakdown: {},
      period,
    }
  }
}

/**
 * Get cost for a model (per 1k tokens)
 */
export function getCostForModel(model: string): number {
  // This would match MODEL_REGISTRY from model-router.ts
  const costs: Record<string, number> = {
    'gpt-4o-mini': 0.15,
    'gpt-4o': 2.50,
    'gpt-4-turbo': 10.00,
    'gpt-4': 30.00,
  }

  return costs[model] || 0.15 // Default to cheapest
}
