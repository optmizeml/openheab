/**
 * PHASE 5: Failure Immunity
 * 
 * When a failure happens, update strategy before retrying
 * NOT just retry same action
 * Retries must differ in approach
 */

import { selectStrategy, recordStrategyFailure, type StrategyType } from './strategy-selection'
import { recordFailedInteraction } from './interaction-memory'
import { recordLayoutBreakage } from './layout-detection'

export interface RetryPlan {
  strategy: StrategyType
  alternativeApproach: string
  shouldRetry: boolean
}

/**
 * Generate retry plan after failure
 */
export async function generateRetryPlan(
  domain: string,
  goalType: string,
  failedStrategy: StrategyType,
  failureReason?: string
): Promise<RetryPlan> {
  // Record failure
  await recordFailedInteraction(domain, goalType, {
    action: failedStrategy,
    error: failureReason,
  })
  
  await recordStrategyFailure(domain, goalType, failedStrategy)
  
  // Select alternative strategy
  const alternativeStrategy = await selectAlternativeStrategy(
    domain,
    goalType,
    failedStrategy
  )
  
  return {
    strategy: alternativeStrategy,
    alternativeApproach: getApproachDescription(alternativeStrategy),
    shouldRetry: true,
  }
}

/**
 * Select alternative strategy (different from failed one)
 */
async function selectAlternativeStrategy(
  domain: string,
  goalType: string,
  failedStrategy: StrategyType
): Promise<StrategyType> {
  const strategies: StrategyType[] = [
    'deterministic_selectors',
    'semantic_navigation',
    'search_fallback',
    'support_contact_fallback',
    'human_assist',
  ]
  
  // Remove failed strategy from options
  const alternatives = strategies.filter(s => s !== failedStrategy)
  
  // Select best alternative
  const bestAlternative = await selectStrategy(domain, goalType)
  
  // If best is the failed one, pick next best
  if (bestAlternative === failedStrategy && alternatives.length > 0) {
    return alternatives[0]
  }
  
  return bestAlternative
}

/**
 * Get approach description
 */
function getApproachDescription(strategy: StrategyType): string {
  const descriptions: Record<StrategyType, string> = {
    'deterministic_selectors': 'Using known working selectors',
    'semantic_navigation': 'Navigating by page content and structure',
    'search_fallback': 'Searching for the target page',
    'support_contact_fallback': 'Contacting support as fallback',
    'human_assist': 'Requesting human assistance',
  }
  
  return descriptions[strategy] || 'Trying alternative approach'
}
