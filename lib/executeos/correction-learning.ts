/**
 * Correction Learning
 * 
 * PHASE 7 — CORRECTION LEARNING
 * 
 * When user says "wrong":
 * - Identify the incorrect assumption
 * - Store a correction rule
 * - Apply it in the future
 * 
 * Builds on error-learning.ts with enhanced detection and application.
 */

import { createClient } from '@/lib/supabase/server'
import { RouterOutput } from './router'
import { IntelligenceMode } from './intelligence-modes'
import { ExecutionPlan } from './planner'
import { getOpenAIClient } from '@/lib/openai'
import { learnFromError, applyLearnedRules, type ErrorType, type LearnedRule } from './error-learning'

export interface CorrectionContext {
  userMessage: string
  originalResponse: string | ExecutionPlan
  routerOutput: RouterOutput
  correctionMessage: string // What user said (e.g., "wrong", "that's not what I meant")
  userId: string
}

export interface CorrectionRule {
  id: string
  userId: string
  incorrectAssumption: string // What the system assumed incorrectly
  correction: string // What the user actually wanted
  triggerPattern: string // Pattern that triggered the incorrect assumption
  ruleType: 'routing' | 'inference' | 'quality' | 'clarification' | 'mode' | 'domain'
  ruleCondition: string // When to apply this rule
  ruleAction: string // What to do instead
  domain?: string
  confidence: number // 0-1, how confident we are in this correction
  appliedCount: number
  successCount: number
  createdAt: string
}

/**
 * Detect and learn from user correction
 */
export async function detectAndLearnCorrection(
  context: CorrectionContext
): Promise<CorrectionRule | null> {
  const { userMessage, originalResponse, routerOutput, correctionMessage, userId } = context

  // Phase 1: Detect correction intent
  const correctionIntent = detectCorrectionIntent(correctionMessage)
  if (!correctionIntent.isCorrection) {
    return null
  }

  // Phase 2: Identify incorrect assumption using LLM
  const incorrectAssumption = await identifyIncorrectAssumption(
    userMessage,
    originalResponse,
    routerOutput,
    correctionMessage
  )

  if (!incorrectAssumption) {
    return null
  }

  // Phase 3: Generate correction rule
  const rule = await generateCorrectionRule(
    userMessage,
    originalResponse,
    routerOutput,
    incorrectAssumption,
    correctionMessage
  )

  if (!rule) {
    return null
  }

  // Phase 4: Store correction rule
  const correctionRule: CorrectionRule = {
    id: `correction_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    userId,
    incorrectAssumption: incorrectAssumption.assumption,
    correction: incorrectAssumption.correctIntent,
    triggerPattern: extractTriggerPattern(userMessage),
    ruleType: rule.type,
    ruleCondition: rule.condition,
    ruleAction: rule.action,
    domain: routerOutput.domain,
    confidence: incorrectAssumption.confidence,
    appliedCount: 0,
    successCount: 0,
    createdAt: new Date().toISOString(),
  }

  await storeCorrectionRule(correctionRule)

  // Also learn from error using existing error-learning system
  const errorType = mapCorrectionToErrorType(incorrectAssumption.assumption, routerOutput)
  await learnFromError(userId, userMessage, routerOutput, errorType, correctionMessage)

  return correctionRule
}

/**
 * Detect if user message is a correction
 */
export function detectCorrectionIntent(message: string): {
  isCorrection: boolean
  severity: 'low' | 'medium' | 'high'
  correctionType?: 'wrong' | 'not_what_i_meant' | 'incorrect' | 'change' | 'undo'
} {
  const lowerMessage = message.toLowerCase()

  // Check in order of specificity - more specific patterns first
  if (lowerMessage.includes('incorrect') || lowerMessage.includes('inaccurate') || lowerMessage.includes('not accurate') || lowerMessage.includes('false')) {
    return {
      isCorrection: true,
      severity: 'medium',
      correctionType: 'incorrect',
    }
  }
  
  if (lowerMessage.includes('wrong') || lowerMessage.includes('not right') || lowerMessage.includes('that\'s wrong') || lowerMessage.includes('that\'s not right')) {
    return {
      isCorrection: true,
      severity: 'high',
      correctionType: 'wrong',
    }
  }
  
  if (lowerMessage.includes('not what i meant') || lowerMessage.includes('that\'s not what i meant') || lowerMessage.includes('not what i wanted') || lowerMessage.includes('misunderstood')) {
    return {
      isCorrection: true,
      severity: 'medium',
      correctionType: 'not_what_i_meant',
    }
  }
  
  if (lowerMessage.includes('change') || lowerMessage.includes('different') || lowerMessage.includes('instead') || lowerMessage.includes('rather') || lowerMessage.includes('actually')) {
    return {
      isCorrection: true,
      severity: 'medium',
      correctionType: 'change',
    }
  }
  
  if (lowerMessage.includes('undo') || lowerMessage.includes('cancel') || lowerMessage.includes('stop') || lowerMessage.includes('don\'t') || lowerMessage.includes('never mind')) {
    return {
      isCorrection: true,
      severity: 'high',
      correctionType: 'undo',
    }
  }

  return { isCorrection: false, severity: 'low' }
}

/**
 * Identify incorrect assumption using LLM
 */
async function identifyIncorrectAssumption(
  userMessage: string,
  originalResponse: string | ExecutionPlan,
  routerOutput: RouterOutput,
  correctionMessage: string
): Promise<{
  assumption: string
  correctIntent: string
  confidence: number
} | null> {
  const openai = getOpenAIClient()

  const responseText = typeof originalResponse === 'string' 
    ? originalResponse 
    : JSON.stringify(originalResponse, null, 2)

  const prompt = `The user said their request was wrong. Identify what the system assumed incorrectly.

User's Original Request: "${userMessage}"
User's Correction: "${correctionMessage}"

System's Response:
${responseText}

System's Routing:
- Mode: ${routerOutput.mode}
- Domain: ${routerOutput.domain}
- Confidence: ${((typeof routerOutput.confidence === 'object' ? routerOutput.confidence.mode : routerOutput.confidence) * 100).toFixed(0)}%

What did the system assume incorrectly? What did the user actually want?

Return JSON:
{
  "assumption": "What the system incorrectly assumed (e.g., 'assumed user wanted to execute', 'assumed user wanted email sent', 'assumed wrong domain')",
  "correctIntent": "What the user actually wanted",
  "confidence": 0.0-1.0
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a correction analyzer. Identify what the system assumed incorrectly and what the user actually wanted.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const content = response.choices[0]?.message?.content
    if (!content) {
      return null
    }

    const parsed = JSON.parse(content)
    return {
      assumption: parsed.assumption || 'Unknown assumption',
      correctIntent: parsed.correctIntent || userMessage,
      confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.7,
    }
  } catch (error) {
    console.warn('Failed to identify incorrect assumption:', error)
    return null
  }
}

/**
 * Generate correction rule from incorrect assumption
 */
async function generateCorrectionRule(
  userMessage: string,
  originalResponse: string | ExecutionPlan,
  routerOutput: RouterOutput,
  incorrectAssumption: { assumption: string; correctIntent: string; confidence: number },
  correctionMessage: string
): Promise<{
  type: CorrectionRule['ruleType']
  condition: string
  action: string
} | null> {
  const openai = getOpenAIClient()

  const prompt = `Generate a correction rule to prevent this mistake in the future.

User's Original Request: "${userMessage}"
User's Correction: "${correctionMessage}"

Incorrect Assumption: "${incorrectAssumption.assumption}"
Correct Intent: "${incorrectAssumption.correctIntent}"

System's Routing:
- Mode: ${routerOutput.mode}
- Domain: ${routerOutput.domain}

Generate a rule that will prevent this incorrect assumption in the future.

Rule types:
- routing: Adjust mode/domain classification
- inference: Adjust inference behavior
- quality: Adjust quality gates
- clarification: Adjust clarification triggers
- mode: Force specific mode
- domain: Force specific domain

Return JSON:
{
  "type": "routing" | "inference" | "quality" | "clarification" | "mode" | "domain",
  "condition": "When to apply this rule (e.g., 'message.includes(\"write\") && currentMode === \"EXECUTE\"')",
  "action": "What to do instead (e.g., 'forceMode(\"THINK\")', 'requireClarification()', 'neverInfer(\"recipient\")')"
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a rule generator. Generate correction rules that prevent mistakes.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const content = response.choices[0]?.message?.content
    if (!content) {
      return null
    }

    const parsed = JSON.parse(content)
    return {
      type: parsed.type || 'routing',
      condition: parsed.condition || `message.includes("${extractTriggerPattern(userMessage)}")`,
      action: parsed.action || 'requireClarification()',
    }
  } catch (error) {
    console.warn('Failed to generate correction rule:', error)
    return null
  }
}

/**
 * Extract trigger pattern from message
 */
function extractTriggerPattern(message: string): string {
  const keyPhrases = [
    'write', 'send', 'schedule', 'create', 'plan', 'research',
    'analyze', 'compare', 'draft', 'email', 'message',
  ]

  const lowerMessage = message.toLowerCase()
  for (const phrase of keyPhrases) {
    if (lowerMessage.includes(phrase)) {
      return phrase
    }
  }

  return message.substring(0, 30) // Fallback to first 30 chars
}

/**
 * Map correction to error type
 */
function mapCorrectionToErrorType(
  assumption: string,
  routerOutput: RouterOutput
): ErrorType {
  const lowerAssumption = assumption.toLowerCase()

  if (lowerAssumption.includes('mode') || lowerAssumption.includes('execute') || lowerAssumption.includes('think')) {
    return 'wrong_mode'
  }
  if (lowerAssumption.includes('domain')) {
    return 'wrong_domain'
  }
  if (lowerAssumption.includes('execution language') || lowerAssumption.includes('send') || lowerAssumption.includes('execute')) {
    return 'execution_language_leak'
  }
  if (lowerAssumption.includes('clarification') || lowerAssumption.includes('unclear')) {
    return 'missing_clarification'
  }
  if (lowerAssumption.includes('infer') || lowerAssumption.includes('assume')) {
    return 'incorrect_inference'
  }
  if (lowerAssumption.includes('quality') || lowerAssumption.includes('incomplete')) {
    return 'low_quality'
  }

  return 'other'
}

/**
 * Store correction rule
 */
async function storeCorrectionRule(rule: CorrectionRule): Promise<void> {
  const supabase = await createClient()

  try {
    await supabase.from('correction_rules').insert({
      id: rule.id,
      user_id: rule.userId,
      incorrect_assumption: rule.incorrectAssumption,
      correction: rule.correction,
      trigger_pattern: rule.triggerPattern,
      rule_type: rule.ruleType,
      rule_condition: rule.ruleCondition,
      rule_action: rule.ruleAction,
      domain: rule.domain,
      confidence: rule.confidence,
      applied_count: rule.appliedCount,
      success_count: rule.successCount,
      created_at: rule.createdAt,
    })
  } catch (error) {
    console.warn('Failed to store correction rule:', error)
  }
}

/**
 * Apply correction rules to future requests
 */
export async function applyCorrectionRules(
  userId: string,
  message: string,
  routerOutput: RouterOutput
): Promise<{
  adjustedMode?: IntelligenceMode
  adjustedDomain?: string
  requiresClarification?: boolean
  blockedInferences?: string[]
  appliedRules: string[] // Rule IDs that were applied
}> {
  const supabase = await createClient()

  try {
    // Get active correction rules for this user
    const { data: rules } = await supabase
      .from('correction_rules')
      .select('*')
      .eq('user_id', userId)
      .gte('confidence', 0.6) // Only apply rules with >60% confidence
      .order('success_count', { ascending: false }) // Apply most successful rules first

    if (!rules || rules.length === 0) {
      return { appliedRules: [] }
    }

    const lowerMessage = message.toLowerCase()
    const adjustments: any = {
      appliedRules: [],
    }

    for (const rule of rules) {
      // Check if rule condition matches
      if (matchesRuleCondition(rule.rule_condition, message, routerOutput)) {
        // Apply rule action
        applyRuleAction(rule.rule_action, adjustments, routerOutput)
        adjustments.appliedRules.push(rule.id)

        // Increment applied count
        await supabase
          .from('correction_rules')
          .update({ applied_count: rule.applied_count + 1 })
          .eq('id', rule.id)
      }
    }

    return adjustments
  } catch (error) {
    console.warn('Failed to apply correction rules:', error)
    return { appliedRules: [] }
  }
}

/**
 * Check if rule condition matches
 */
function matchesRuleCondition(
  condition: string,
  message: string,
  routerOutput: RouterOutput
): boolean {
  try {
    // Simple condition matching (could be enhanced)
    const lowerMessage = message.toLowerCase()
    
    // Check for pattern matches
    if (condition.includes('message.includes')) {
      const patternMatch = condition.match(/message\.includes\("([^"]+)"\)/)
      if (patternMatch && !lowerMessage.includes(patternMatch[1].toLowerCase())) {
        return false
      }
    }

    if (condition.includes('currentMode')) {
      const modeMatch = condition.match(/currentMode\s*===\s*"(\w+)"/)
      if (modeMatch && routerOutput.mode !== modeMatch[1]) {
        return false
      }
    }

    if (condition.includes('domain')) {
      const domainMatch = condition.match(/domain\s*===\s*"(\w+)"/)
      if (domainMatch && routerOutput.domain !== domainMatch[1]) {
        return false
      }
    }

    return true
  } catch (error) {
    console.warn('Failed to match rule condition:', error)
    return false
  }
}

/**
 * Apply rule action
 */
function applyRuleAction(
  action: string,
  adjustments: any,
  routerOutput: RouterOutput
): void {
  // Force mode
  if (action.includes('forceMode')) {
    const modeMatch = action.match(/forceMode\("(\w+)"\)/)
    if (modeMatch) {
      adjustments.adjustedMode = modeMatch[1] as IntelligenceMode
    }
  }

  // Require clarification
  if (action.includes('requireClarification')) {
    adjustments.requiresClarification = true
  }

  // Never infer
  if (action.includes('neverInfer')) {
    const inferMatch = action.match(/neverInfer\("([^"]+)"\)/)
    if (inferMatch) {
      if (!adjustments.blockedInferences) {
        adjustments.blockedInferences = []
      }
      adjustments.blockedInferences.push(inferMatch[1])
    }
  }

  // Force domain
  if (action.includes('forceDomain')) {
    const domainMatch = action.match(/forceDomain\("(\w+)"\)/)
    if (domainMatch) {
      adjustments.adjustedDomain = domainMatch[1]
    }
  }
}

/**
 * Record rule success (when rule prevents a mistake)
 */
export async function recordRuleSuccess(
  ruleId: string,
  preventedMistake: boolean
): Promise<void> {
  const supabase = await createClient()

  try {
    const { data: rule } = await supabase
      .from('correction_rules')
      .select('success_count, applied_count')
      .eq('id', ruleId)
      .single()

    if (!rule) return

    const newSuccessCount = preventedMistake 
      ? rule.success_count + 1 
      : rule.success_count

    await supabase
      .from('correction_rules')
      .update({ success_count: newSuccessCount })
      .eq('id', ruleId)
  } catch (error) {
    console.warn('Failed to record rule success:', error)
  }
}
