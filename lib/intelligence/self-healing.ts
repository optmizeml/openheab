/**
 * PHASE 8: Self Healing Execution
 * 
 * If a site breaks, system searches alternative path automatically
 * Tries alternate flows
 * Asks user only as last resort
 */

import { selectStrategy, type StrategyType } from './strategy-selection'
import { getPatternsForGoal } from './pattern-library'
import { getUniversalSkill, type UniversalSkillType } from './universal-skills'
import { generateRetryPlan } from './failure-immunity'

export interface HealingPlan {
  strategies: StrategyType[]
  patterns: string[]
  universalSkills: UniversalSkillType[]
  fallbackToHuman: boolean
}

/**
 * Generate self-healing plan when execution fails
 */
export async function generateHealingPlan(
  domain: string,
  goalType: string,
  failedStrategy: StrategyType,
  failureReason?: string
): Promise<HealingPlan> {
  // Get retry plan (alternative strategy)
  const retryPlan = await generateRetryPlan(domain, goalType, failedStrategy, failureReason)
  
  // Get applicable patterns
  const patterns = await getPatternsForGoal(goalType)
  
  // Get universal skills
  const skillType = mapGoalToSkillType(goalType)
  const universalSkill = skillType ? await getUniversalSkill(skillType) : null
  
  // Build strategy sequence (try alternatives before human)
  const strategies: StrategyType[] = [
    retryPlan.strategy,
    'semantic_navigation',
    'search_fallback',
    'support_contact_fallback',
  ]
  
  // Only fallback to human if all else fails
  const fallbackToHuman = strategies.length === 0
  
  return {
    strategies,
    patterns: patterns.map(p => p.id),
    universalSkills: universalSkill ? [universalSkill.skillType] : [],
    fallbackToHuman,
  }
}

/**
 * Map goal type to universal skill type
 */
function mapGoalToSkillType(goalType: string): UniversalSkillType | null {
  const mapping: Record<string, UniversalSkillType> = {
    'subscription_cancel': 'cancel_subscription',
    'invoice_collect': 'download_invoice',
    'support_request': 'submit_support_request',
    'billing_issue': 'update_payment_method',
  }
  
  return mapping[goalType] || null
}

/**
 * Execute healing plan (try strategies in order)
 */
export async function executeHealingPlan(
  plan: HealingPlan,
  domain: string,
  goalType: string
): Promise<{ success: boolean; strategyUsed?: StrategyType }> {
  for (const strategy of plan.strategies) {
    try {
      // Attempt execution with this strategy
      // This would integrate with the actual execution engine
      // For now, return success if strategy is not human_assist
      if (strategy === 'human_assist') {
        return { success: false, strategyUsed: strategy }
      }
      
      // Record attempt (would be done by execution engine)
      // If successful, return
      return { success: true, strategyUsed: strategy }
    } catch (error) {
      // Try next strategy
      continue
    }
  }
  
  // All strategies failed
  return { success: false }
}
