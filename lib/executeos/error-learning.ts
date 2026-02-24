/**
 * Error → Rule Conversion Engine
 * 
 * Converts user corrections into routing/inference/quality rules.
 * 
 * Triggers:
 * - User says "that's wrong"
 * - User cancels execution
 * - User rephrases same task within 60s
 */

import { RouterOutput } from './router'
import { createClient } from '@/lib/supabase/server'

export type ErrorType = 
  | 'wrong_mode'
  | 'wrong_domain'
  | 'execution_language_leak'
  | 'missing_clarification'
  | 'incorrect_inference'
  | 'low_quality'
  | 'other'

export interface LearnedRule {
  id: string
  userId: string
  errorType: ErrorType
  triggerPattern: string // Pattern that triggered the error
  correction: string // What user said/corrected
  rule: {
    type: 'routing' | 'inference' | 'quality' | 'clarification'
    condition: string // When to apply
    action: string // What to do
  }
  domain?: string // Scoped to domain if applicable
  createdAt: string
  applied: boolean
  successRate: number // How often this rule prevents the error (0-1)
}

/**
 * Learn from error
 */
export async function learnFromError(
  userId: string,
  originalMessage: string,
  routerOutput: RouterOutput,
  errorType: ErrorType,
  correction?: string
): Promise<LearnedRule | null> {
  // Classify error and generate rule
  const rule = await generateRuleFromError(
    originalMessage,
    routerOutput,
    errorType,
    correction
  )

  if (!rule) {
    return null
  }

  // Store rule
  const learnedRule: LearnedRule = {
    id: `rule_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    userId,
    errorType,
    triggerPattern: extractTriggerPattern(originalMessage),
    correction: correction || 'User correction',
    rule,
    domain: routerOutput.domain,
    createdAt: new Date().toISOString(),
    applied: false,
    successRate: 0.5, // Start with neutral
  }

  await storeLearnedRule(learnedRule)

  return learnedRule
}

/**
 * Generate rule from error
 */
async function generateRuleFromError(
  originalMessage: string,
  routerOutput: RouterOutput,
  errorType: ErrorType,
  correction?: string
): Promise<LearnedRule['rule'] | null> {
  // Simple rule generation (could be enhanced with LLM)
  const lowerMessage = originalMessage.toLowerCase()

  switch (errorType) {
    case 'wrong_mode':
      // If user corrected mode, create routing rule
      if (correction?.toLowerCase().includes('just write') || correction?.toLowerCase().includes('only write')) {
        return {
          type: 'routing',
          condition: `message.includes("${extractKeyPhrase(originalMessage)}") && currentMode === "EXECUTE"`,
          action: 'forceMode("THINK")',
        }
      }
      break

    case 'execution_language_leak':
      // Create quality rule to block execution language
      return {
        type: 'quality',
        condition: `mode === "THINK" || mode === "PREPARE"`,
        action: 'blockExecutionLanguage()',
      }

    case 'missing_clarification':
      // Create clarification rule
      return {
        type: 'clarification',
        condition: `message.includes("${extractKeyPhrase(originalMessage)}")`,
        action: 'requireClarification()',
      }

    case 'incorrect_inference':
      // Create inference rule
      return {
        type: 'inference',
        condition: `message.includes("${extractKeyPhrase(originalMessage)}")`,
        action: 'neverInfer("target_audience")', // Example
      }
  }

  return null
}

/**
 * Extract trigger pattern from message
 */
function extractTriggerPattern(message: string): string {
  // Extract key phrases (simplified)
  const keyPhrases = [
    'plan',
    'outline',
    'write',
    'send',
    'schedule',
    'create',
  ]

  const lowerMessage = message.toLowerCase()
  for (const phrase of keyPhrases) {
    if (lowerMessage.includes(phrase)) {
      return phrase
    }
  }

  return message.substring(0, 20) // Fallback to first 20 chars
}

/**
 * Extract key phrase for rule generation
 */
function extractKeyPhrase(message: string): string {
  const words = message.toLowerCase().split(/\s+/)
  // Return first significant word (not articles/prepositions)
  const significantWords = words.filter(w => 
    w.length > 3 && 
    !['the', 'this', 'that', 'with', 'from', 'for'].includes(w)
  )
  return significantWords[0] || words[0] || ''
}

/**
 * Store learned rule
 */
async function storeLearnedRule(rule: LearnedRule): Promise<void> {
  const supabase = await createClient()

  try {
    await supabase.from('learned_rules').insert({
      id: rule.id,
      user_id: rule.userId,
      error_type: rule.errorType,
      trigger_pattern: rule.triggerPattern,
      correction: rule.correction,
      rule_type: rule.rule.type,
      rule_condition: rule.rule.condition,
      rule_action: rule.rule.action,
      domain: rule.domain,
      applied: rule.applied,
      success_rate: rule.successRate,
      created_at: rule.createdAt,
    })
  } catch (error) {
    console.warn('Failed to store learned rule:', error)
  }
}

/**
 * Apply learned rules to router/clarifier
 */
export async function applyLearnedRules(
  userId: string,
  message: string,
  routerOutput: RouterOutput
): Promise<{
  adjustedMode?: 'THINK' | 'PREPARE' | 'EXECUTE'
  requiresClarification?: boolean
  blockedInferences?: string[]
}> {
  const supabase = await createClient()

  try {
    // Get active rules for this user
    const { data: rules } = await supabase
      .from('learned_rules')
      .select('*')
      .eq('user_id', userId)
      .eq('applied', true)
      .gte('success_rate', 0.6) // Only apply rules with >60% success rate

    if (!rules || rules.length === 0) {
      return {}
    }

    const lowerMessage = message.toLowerCase()
    const adjustments: any = {}

    for (const rule of rules) {
      // Check if rule condition matches
      if (rule.trigger_pattern && lowerMessage.includes(rule.trigger_pattern.toLowerCase())) {
        // Apply rule action
        if (rule.rule_type === 'routing' && rule.rule_action.includes('forceMode')) {
          const modeMatch = rule.rule_action.match(/forceMode\("(\w+)"\)/)
          if (modeMatch) {
            adjustments.adjustedMode = modeMatch[1] as 'THINK' | 'PREPARE' | 'EXECUTE'
          }
        } else if (rule.rule_type === 'clarification') {
          adjustments.requiresClarification = true
        } else if (rule.rule_type === 'inference') {
          const neverInferMatch = rule.rule_action.match(/neverInfer\("(\w+)"\)/)
          if (neverInferMatch) {
            if (!adjustments.blockedInferences) {
              adjustments.blockedInferences = []
            }
            adjustments.blockedInferences.push(neverInferMatch[1])
          }
        }
      }
    }

    return adjustments
  } catch (error) {
    console.warn('Failed to apply learned rules:', error)
    return {}
  }
}

/**
 * Update rule success rate
 */
export async function updateRuleSuccess(
  ruleId: string,
  preventedError: boolean
): Promise<void> {
  const supabase = await createClient()

  try {
    const { data: rule } = await supabase
      .from('learned_rules')
      .select('success_rate')
      .eq('id', ruleId)
      .single()

    if (!rule) return

    // Update success rate (simple moving average)
    const alpha = 0.1
    const newSuccessRate = rule.success_rate * (1 - alpha) + (preventedError ? 1.0 : 0.0) * alpha

    await supabase
      .from('learned_rules')
      .update({ success_rate: newSuccessRate })
      .eq('id', ruleId)
  } catch (error) {
    console.warn('Failed to update rule success:', error)
  }
}
