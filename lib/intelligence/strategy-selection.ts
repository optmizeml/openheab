/**
 * PHASE 3: Strategy Evolution
 * 
 * Multiple strategies per goal
 * System chooses based on domain reliability, past success rate, layout version
 */

import { createClient } from '@/lib/supabase/server'
import { isDomainUnstable } from './layout-detection'
import { getInteractionPattern } from './interaction-memory'

export type StrategyType =
  | 'deterministic_selectors'
  | 'semantic_navigation'
  | 'search_fallback'
  | 'support_contact_fallback'
  | 'human_assist'

export interface ExecutionStrategy {
  id: string
  domain?: string
  goalType: string
  strategyType: StrategyType
  successRate: number
  usageCount: number
  lastSuccessAt?: string
}

/**
 * Select best strategy for domain/goal
 */
export async function selectStrategy(
  domain: string,
  goalType: string
): Promise<StrategyType> {
  const supabase = await createClient()
  
  // Check domain stability
  const unstable = await isDomainUnstable(domain)
  if (unstable) {
    // Use more cautious strategies for unstable domains
    return 'semantic_navigation' // More flexible
  }
  
  // Get interaction pattern
  const pattern = await getInteractionPattern(domain, goalType)
  if (pattern && pattern.confidenceScore > 0.7) {
    // High confidence → use deterministic selectors
    return 'deterministic_selectors'
  }
  
  // Get strategies for this domain/goal
  const { data: strategies } = await supabase
    .from('execution_strategies')
    .select('*')
    .eq('goal_type', goalType)
    .or(`domain.is.null,domain.eq.${domain}`)
    .order('success_rate', { ascending: false })
    .limit(5)
  
  if (strategies && strategies.length > 0) {
    // Use best performing strategy
    const best = strategies[0]
    return best.strategy_type as StrategyType
  }
  
  // Default: semantic navigation (most flexible)
  return 'semantic_navigation'
}

/**
 * Record strategy success
 */
export async function recordStrategySuccess(
  domain: string | null,
  goalType: string,
  strategyType: StrategyType
): Promise<void> {
  const supabase = await createClient()
  
  const { data: existing } = await supabase
    .from('execution_strategies')
    .select('*')
    .eq('goal_type', goalType)
    .eq('strategy_type', strategyType)
    .or(domain ? `domain.is.null,domain.eq.${domain}` : 'domain.is.null')
    .single()
  
  const now = new Date().toISOString()
  
  if (existing) {
    const newUsageCount = (existing.usage_count || 0) + 1
    const newSuccessCount = Math.floor((existing.success_rate || 0) * (existing.usage_count || 0) / 100) + 1
    const newSuccessRate = (newSuccessCount / newUsageCount) * 100
    
    await supabase
      .from('execution_strategies')
      .update({
        success_rate: newSuccessRate,
        usage_count: newUsageCount,
        last_success_at: now,
        updated_at: now,
      })
      .eq('id', existing.id)
  } else {
    await supabase
      .from('execution_strategies')
      .insert({
        domain: domain || null,
        goal_type: goalType,
        strategy_type: strategyType,
        success_rate: 100, // First success
        usage_count: 1,
        last_success_at: now,
      })
  }
}

/**
 * Record strategy failure
 */
export async function recordStrategyFailure(
  domain: string | null,
  goalType: string,
  strategyType: StrategyType
): Promise<void> {
  const supabase = await createClient()
  
  const { data: existing } = await supabase
    .from('execution_strategies')
    .select('*')
    .eq('goal_type', goalType)
    .eq('strategy_type', strategyType)
    .or(domain ? `domain.is.null,domain.eq.${domain}` : 'domain.is.null')
    .single()
  
  if (existing) {
    const newUsageCount = (existing.usage_count || 0) + 1
    const currentSuccessCount = Math.floor((existing.success_rate || 0) * (existing.usage_count || 0) / 100)
    const newSuccessRate = (currentSuccessCount / newUsageCount) * 100
    
    await supabase
      .from('execution_strategies')
      .update({
        success_rate: newSuccessRate,
        usage_count: newUsageCount,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
  }
}
