/**
 * COLLECTIVE INTELLIGENCE ENGINE - Preemptive Strategies
 * 
 * PHASE 4: Prepare environment before event occurs
 */

import { createClient } from '@/lib/supabase/server'
import type { EarlyWarning } from './early-warning'

export type PreemptiveStrategyType = 
  | 'request_invoice_early'
  | 'confirm_billing_contact'
  | 'adjust_renewal_timing'
  | 'enforce_approval_rule'
  | 'change_monitoring_frequency'
  | 'pre_authorize_payment'
  | 'verify_account_status'

export interface PreemptiveStrategy {
  id: string
  patternId: string
  strategyType: PreemptiveStrategyType
  strategyDescription: string
  effectivenessScore: number // 0-1
  usageCount: number
  successCount: number
  createdAt: Date
  updatedAt: Date
}

/**
 * Get preemptive strategies for a pattern
 */
export async function getStrategiesForPattern(patternId: string): Promise<PreemptiveStrategy[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('preemptive_strategies')
    .select('*')
    .eq('pattern_id', patternId)
    .order('effectiveness_score', { ascending: false })

  if (error) {
    throw new Error(`Failed to get strategies: ${error.message}`)
  }

  return (data || []).map(mapToPreemptiveStrategy)
}

/**
 * Execute preemptive strategies for early warning
 */
export async function executePreemptiveStrategies(
  organizationId: string,
  warning: EarlyWarning
): Promise<void> {
  const supabase = await createClient()

  // Get strategies for this pattern
  const strategies = await getStrategiesForPattern(warning.patternId)

  if (strategies.length === 0) {
    return // No strategies available
  }

  // Get org user
  const { data: members } = await supabase
    .from('organization_members')
    .select('user_id')
    .eq('organization_id', organizationId)
    .in('role', ['owner', 'admin'])
    .limit(1)
    .single()

  if (!members) {
    return
  }

  const userId = members.user_id

  // Execute top strategy (most effective)
  const topStrategy = strategies[0]

  try {
    // Convert strategy to goal intent
    const intent = generateIntentFromStrategy(topStrategy, warning)
    const goalType = inferGoalTypeFromStrategy(topStrategy.strategyType)

    // Execute via execution engine
    const { executeGoal } = await import('@/lib/executeos/engine')
    const result = await executeGoal(userId, goalType as import('@/lib/executeos/engine').GoalType, {
      intent,
    })

    const terminal = (result as { terminal?: string }).terminal
    if (terminal === 'COMPLETE' || terminal === 'COMPLETE_WITH_PROOF') {
      // Mark warning as prepared
      await supabase
        .from('early_warnings')
        .update({ status: 'prepared' })
        .eq('id', warning.id)

      // Update strategy success count
      await supabase
        .from('preemptive_strategies')
        .update({
          usage_count: topStrategy.usageCount + 1,
          success_count: topStrategy.successCount + 1,
          effectiveness_score: calculateEffectiveness(
            topStrategy.usageCount + 1,
            topStrategy.successCount + 1
          ),
        })
        .eq('id', topStrategy.id)
    }
  } catch (error) {
    console.error('Failed to execute preemptive strategy:', error)
  }
}

/**
 * Initialize default strategies for common patterns
 */
export async function initializeDefaultStrategies(): Promise<void> {
  const supabase = await createClient()

  // Check if strategies already exist
  const { data: existing } = await supabase
    .from('preemptive_strategies')
    .select('id')
    .limit(1)
    .single()

  if (existing) {
    return // Already initialized
  }

  // Default strategies for common patterns
  const defaultStrategies = [
    {
      pattern_id: 'renewal_after_refund',
      strategy_type: 'confirm_billing_contact',
      strategy_description: 'Confirm billing contact before renewal',
      effectiveness_score: 0.7,
    },
    {
      pattern_id: 'invoice_missing_after_vendor_change',
      strategy_type: 'request_invoice_early',
      strategy_description: 'Request invoice early after vendor change',
      effectiveness_score: 0.8,
    },
    {
      pattern_id: 'price_increase_month_6',
      strategy_type: 'adjust_renewal_timing',
      strategy_description: 'Adjust renewal timing before price increase',
      effectiveness_score: 0.6,
    },
    {
      pattern_id: 'payment_retry_after_silence',
      strategy_type: 'pre_authorize_payment',
      strategy_description: 'Pre-authorize payment method',
      effectiveness_score: 0.75,
    },
  ]

  await supabase
    .from('preemptive_strategies')
    .insert(defaultStrategies)
}

// Helper functions

function generateIntentFromStrategy(strategy: PreemptiveStrategy, warning: EarlyWarning): string {
  // Generate intent based on strategy type and warning
  const baseIntent = strategy.strategyDescription
  
  if (warning.recommendedPreparation) {
    return `${baseIntent}. ${warning.recommendedPreparation}`
  }
  
  return baseIntent
}

function inferGoalTypeFromStrategy(strategyType: PreemptiveStrategyType): string {
  const map: Record<PreemptiveStrategyType, string> = {
    request_invoice_early: 'download_invoice',
    confirm_billing_contact: 'verify_account',
    adjust_renewal_timing: 'review_subscription',
    enforce_approval_rule: 'custom',
    change_monitoring_frequency: 'custom',
    pre_authorize_payment: 'update_payment_method',
    verify_account_status: 'verify_account',
  }
  return map[strategyType] || 'custom'
}

function calculateEffectiveness(usageCount: number, successCount: number): number {
  if (usageCount === 0) return 0.5
  return successCount / usageCount
}

function mapToPreemptiveStrategy(row: any): PreemptiveStrategy {
  return {
    id: row.id,
    patternId: row.pattern_id,
    strategyType: row.strategy_type,
    strategyDescription: row.strategy_description,
    effectivenessScore: parseFloat(row.effectiveness_score),
    usageCount: row.usage_count,
    successCount: row.success_count,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}
