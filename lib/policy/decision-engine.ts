/**
 * POLICY BRAIN - Action Decision Engine
 * 
 * PHASE 2: Evaluates risk/confidence/policy before actions
 */

import { getUserPolicy } from './user-policy'
import { getDecisionException } from './decision-exceptions'
import type { PolicyCategory, ActionRule } from './user-policy'

export type DecisionResult = 'auto_execute' | 'ask_user' | 'do_not_execute'

export interface DecisionContext {
  userId: string
  category: PolicyCategory
  domain: string
  actionType: string
  riskLevel: 'low' | 'medium' | 'high' | 'critical'
  confidence: 'certain' | 'very_likely' | 'needs_review'
  reversible: boolean
  amount?: number
  isNewDomain?: boolean
}

export interface DecisionOutput {
  decision: DecisionResult
  reason: string
  policyRule?: ActionRule
  exceptionRule?: ActionRule
}

/**
 * PHASE 2: Make decision based on policy, risk, confidence
 */
export async function makeDecision(context: DecisionContext): Promise<DecisionOutput> {
  // PHASE 4: Check for domain-specific exception first
  const exception = await getDecisionException(context.userId, context.domain, context.category)
  if (exception) {
    return {
      decision: exception.overrideAction === 'auto' ? 'auto_execute' : 
                exception.overrideAction === 'never' ? 'do_not_execute' : 'ask_user',
      reason: `Exception rule for ${context.domain}: ${exception.overrideAction}`,
      exceptionRule: exception.overrideAction,
    }
  }

  // Get user policy for category
  const policy = await getUserPolicy(context.userId, context.category)

  // PHASE 6: Safety guardrails - never auto-execute when:
  // 1. Confidence below threshold
  const confidenceOrder: Record<string, number> = {
    'needs_review': 0,
    'very_likely': 1,
    'certain': 2,
  }
  const policyConfidenceOrder = confidenceOrder[policy.confidenceThreshold] || 0
  const actionConfidenceOrder = confidenceOrder[context.confidence] || 0

  if (actionConfidenceOrder < policyConfidenceOrder) {
    return {
      decision: 'ask_user',
      reason: `Confidence (${context.confidence}) below policy threshold (${policy.confidenceThreshold})`,
      policyRule: policy.actionRule,
    }
  }

  // 2. Irreversible + high risk
  if (!context.reversible && (context.riskLevel === 'high' || context.riskLevel === 'critical')) {
    return {
      decision: 'ask_user',
      reason: `Irreversible action with ${context.riskLevel} risk requires approval`,
      policyRule: policy.actionRule,
    }
  }

  // 3. New domain category unseen
  if (context.isNewDomain && policy.actionRule === 'auto') {
    return {
      decision: 'ask_user',
      reason: `New domain ${context.domain} requires first-time approval`,
      policyRule: policy.actionRule,
    }
  }

  // Apply policy rule
  switch (policy.actionRule) {
    case 'never':
      return {
        decision: 'do_not_execute',
        reason: `Policy: never execute ${context.category} actions`,
        policyRule: 'never',
      }

    case 'auto':
      // Check amount limit if set
      if (policy.maxAmount && context.amount && context.amount > policy.maxAmount) {
        return {
          decision: 'ask_user',
          reason: `Amount (${context.amount}) exceeds policy limit (${policy.maxAmount})`,
          policyRule: 'auto',
        }
      }

      // Check time buffer
      if (policy.timeBufferDays > 0) {
        // Would need to check last execution time - for now, allow
        // TODO: Implement time buffer check
      }

      return {
        decision: 'auto_execute',
        reason: `Policy: auto-execute ${context.category} actions`,
        policyRule: 'auto',
      }

    case 'ask':
    default:
      return {
        decision: 'ask_user',
        reason: `Policy: ask before ${context.category} actions`,
        policyRule: 'ask',
      }
  }
}

/**
 * PHASE 6: Check if action is safe to auto-execute
 */
export function isSafeToAutoExecute(context: DecisionContext): boolean {
  // Never auto-execute critical risk
  if (context.riskLevel === 'critical') {
    return false
  }

  // Never auto-execute irreversible high-risk
  if (!context.reversible && context.riskLevel === 'high') {
    return false
  }

  // Never auto-execute with low confidence
  if (context.confidence === 'needs_review') {
    return false
  }

  return true
}
