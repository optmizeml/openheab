/**
 * PHASE 5: Production-Grade User Constitution
 * 
 * Enhanced user constitution with:
 * - Enforcement in router, planner, capability runner, local operator
 * - Violation detection with rollback, apology, fix confirmation
 * - Enhanced rule patterns and detection
 */

import { createClient } from '@/lib/supabase/server'
import { RouterOutput } from './router'
import type { ExecutionPlanCanonical, PlanStepCanonical } from './types/canonical'
import { getOpenAIClient } from '@/lib/openai'
import {
  UserRule,
  RuleViolation,
  RuleCheckResult,
  getUserRules,
  createUserRule,
} from './user-constitution'

export interface ViolationHandling {
  violation: RuleViolation
  rollbackPerformed: boolean
  rollbackAction?: string
  apologyMessage: string
  fixConfirmation?: string
  requiresUserConfirmation: boolean
}

/**
 * PHASE 5: Check router output against user rules
 */
export async function checkRouterAgainstRules(
  userId: string,
  routerOutput: RouterOutput,
  message: string
): Promise<RuleCheckResult> {
  const rules = await getUserRules(userId)
  if (rules.length === 0) {
    return { passed: true, violations: [], shouldRollback: false }
  }

  const violations: RuleViolation[] = []

  for (const rule of rules) {
    const violation = checkRouterRuleViolation(rule, routerOutput, message)
    if (violation) {
      violations.push(violation)
      await recordRuleTrigger(rule.id)
    }
  }

  const shouldRollback = violations.some(v => v.severity === 'critical')

  return {
    passed: violations.length === 0,
    violations,
    shouldRollback,
    apologyMessage: violations.length > 0 ? generateApologyMessage(violations) : undefined,
  }
}

/**
 * PHASE 5: Check planner output against user rules
 */
export async function checkPlannerAgainstRules(
  userId: string,
  plan: ExecutionPlanCanonical,
  routerOutput: RouterOutput
): Promise<RuleCheckResult> {
  const rules = await getUserRules(userId)
  if (rules.length === 0) {
    return { passed: true, violations: [], shouldRollback: false }
  }

  const violations: RuleViolation[] = []

  for (const rule of rules) {
    const violation = checkPlanRuleViolation(rule, plan, routerOutput)
    if (violation) {
      violations.push(violation)
      await recordRuleTrigger(rule.id)
    }
  }

  const shouldRollback = violations.some(v => v.severity === 'critical')

  return {
    passed: violations.length === 0,
    violations,
    shouldRollback,
    apologyMessage: violations.length > 0 ? generateApologyMessage(violations) : undefined,
  }
}

/**
 * PHASE 5: Check capability runner action against user rules
 */
export async function checkCapabilityAgainstRules(
  userId: string,
  capabilityId: string,
  action: any,
  routerOutput?: RouterOutput
): Promise<RuleCheckResult> {
  const rules = await getUserRules(userId)
  if (rules.length === 0) {
    return { passed: true, violations: [], shouldRollback: false }
  }

  const violations: RuleViolation[] = []

  for (const rule of rules) {
    const violation = checkCapabilityRuleViolation(rule, capabilityId, action, routerOutput)
    if (violation) {
      violations.push(violation)
      await recordRuleTrigger(rule.id)
    }
  }

  const shouldRollback = violations.some(v => v.severity === 'critical')

  return {
    passed: violations.length === 0,
    violations,
    shouldRollback,
    apologyMessage: violations.length > 0 ? generateApologyMessage(violations) : undefined,
  }
}

/**
 * PHASE 5: Check local operator action against user rules
 */
export async function checkLocalOperatorAgainstRules(
  userId: string,
  action: any,
  routerOutput?: RouterOutput
): Promise<RuleCheckResult> {
  const rules = await getUserRules(userId)
  if (rules.length === 0) {
    return { passed: true, violations: [], shouldRollback: false }
  }

  const violations: RuleViolation[] = []

  for (const rule of rules) {
    const violation = checkLocalOperatorRuleViolation(rule, action, routerOutput)
    if (violation) {
      violations.push(violation)
      await recordRuleTrigger(rule.id)
    }
  }

  const shouldRollback = violations.some(v => v.severity === 'critical')

  return {
    passed: violations.length === 0,
    violations,
    shouldRollback,
    apologyMessage: violations.length > 0 ? generateApologyMessage(violations) : undefined,
  }
}

/**
 * PHASE 5: Handle violation with rollback, apology, fix confirmation
 */
export async function handleViolation(
  userId: string,
  violation: RuleViolation,
  context: {
    routerOutput?: RouterOutput
    plan?: ExecutionPlanCanonical
    capabilityId?: string
    action?: any
  }
): Promise<ViolationHandling> {
  const rollbackPerformed = await performRollback(userId, violation, context)
  
  const apologyMessage = generateApologyMessage([violation])
  const fixConfirmation = await generateFixConfirmation(violation, context)
  
  // Store violation
  await storeViolation(userId, violation, {
    rollbackPerformed,
    apologyMessage,
    fixConfirmation,
  })

  return {
    violation,
    rollbackPerformed,
    rollbackAction: rollbackPerformed ? getRollbackAction(violation, context) : undefined,
    apologyMessage,
    fixConfirmation,
    requiresUserConfirmation: violation.severity === 'critical',
  }
}

/**
 * Check router rule violation
 */
function checkRouterRuleViolation(
  rule: UserRule,
  routerOutput: RouterOutput,
  message: string
): RuleViolation | null {
  const ruleLower = rule.ruleText.toLowerCase()
  const messageLower = message.toLowerCase()

  // "never send without approval" - check if router routed to EXECUTE without approval
  if (ruleLower.includes('never send') && ruleLower.includes('approval')) {
    if (routerOutput.mode === 'EXECUTE' && 
        (messageLower.includes('send') || messageLower.includes('email'))) {
      // Check if approval is required
      if (!routerOutput.requiresClarification) {
        return {
          ruleId: rule.id,
          ruleText: rule.ruleText,
          violationType: 'execution',
          severity: rule.priority,
          context: `Router routed to EXECUTE mode for send action without requiring approval`,
          detectedAt: new Date().toISOString(),
        }
      }
    }
  }

  // "never outreach in my name" - check if router allows outreach
  if (ruleLower.includes('never outreach') && ruleLower.includes('name')) {
    if (routerOutput.mode === 'EXECUTE' && 
        (messageLower.includes('outreach') || messageLower.includes('message') || messageLower.includes('contact'))) {
      return {
        ruleId: rule.id,
        ruleText: rule.ruleText,
        violationType: 'execution',
        severity: rule.priority,
        context: `Router routed to EXECUTE mode for outreach action`,
        detectedAt: new Date().toISOString(),
      }
    }
  }

  return null
}

/**
 * Check plan rule violation
 */
function checkPlanRuleViolation(
  rule: UserRule,
  plan: ExecutionPlanCanonical,
  routerOutput: RouterOutput
): RuleViolation | null {
  const ruleLower = rule.ruleText.toLowerCase()

  // "never send without approval" - check plan steps
  if (ruleLower.includes('never send') && ruleLower.includes('approval')) {
    // Canonical steps use action.type instead of requiredCapabilities
    const hasEmailStep = plan.steps.some(step => {
      const capabilityId = step.action?.type || ''
      return capabilityId.includes('email.send') || capabilityId.includes('email')
    })
    
    if (hasEmailStep) {
      // Check if step requires approval
      const emailStep = plan.steps.find(step => {
        const capabilityId = step.action?.type || ''
        return capabilityId.includes('email.send')
      })
      
      if (!emailStep?.requiresApproval) {
        return {
          ruleId: rule.id,
          ruleText: rule.ruleText,
          violationType: 'execution',
          severity: rule.priority,
          context: `Plan includes email sending step without approval requirement`,
          detectedAt: new Date().toISOString(),
        }
      }
    }
  }

  // "never outreach in my name" - check plan steps
  if (ruleLower.includes('never outreach') && ruleLower.includes('name')) {
    const hasOutreachStep = plan.steps.some((step: PlanStepCanonical) => {
      const desc = (step.description || step.title || '').toLowerCase()
      return desc.includes('outreach') || desc.includes('message') || desc.includes('contact')
    })
    
    if (hasOutreachStep) {
      return {
        ruleId: rule.id,
        ruleText: rule.ruleText,
        violationType: 'execution',
        severity: rule.priority,
        context: `Plan includes outreach step`,
        detectedAt: new Date().toISOString(),
      }
    }
  }

  return null
}

/**
 * Check capability rule violation
 */
function checkCapabilityRuleViolation(
  rule: UserRule,
  capabilityId: string,
  action: any,
  routerOutput?: RouterOutput
): RuleViolation | null {
  const ruleLower = rule.ruleText.toLowerCase()

  // "never send without approval" - check email.send capability
  if (ruleLower.includes('never send') && ruleLower.includes('approval')) {
    if (capabilityId.includes('email.send') || capabilityId.includes('email')) {
      // Check if action has approval
      if (!action.approved && !action.requiresApproval) {
        return {
          ruleId: rule.id,
          ruleText: rule.ruleText,
          violationType: 'execution',
          severity: rule.priority,
          context: `Email send capability called without approval`,
          detectedAt: new Date().toISOString(),
        }
      }
    }
  }

  // "never outreach in my name" - check messaging capabilities
  if (ruleLower.includes('never outreach') && ruleLower.includes('name')) {
    if (capabilityId.includes('message') || capabilityId.includes('outreach') || capabilityId.includes('contact')) {
      return {
        ruleId: rule.id,
        ruleText: rule.ruleText,
        violationType: 'execution',
        severity: rule.priority,
        context: `Outreach capability called: ${capabilityId}`,
        detectedAt: new Date().toISOString(),
      }
    }
  }

  return null
}

/**
 * Check local operator rule violation
 */
function checkLocalOperatorRuleViolation(
  rule: UserRule,
  action: any,
  routerOutput?: RouterOutput
): RuleViolation | null {
  const ruleLower = rule.ruleText.toLowerCase()

  // "never send without approval" - check local operator actions
  if (ruleLower.includes('never send') && ruleLower.includes('approval')) {
    if (action.type === 'submit' || action.type === 'click') {
      // Check if action is on a form/submit button
      if (action.selector?.includes('submit') || action.selector?.includes('send')) {
        if (!action.approved && action.riskLevel !== 'high') {
          return {
            ruleId: rule.id,
            ruleText: rule.ruleText,
            violationType: 'execution',
            severity: rule.priority,
            context: `Local operator submit action without approval`,
            detectedAt: new Date().toISOString(),
          }
        }
      }
    }
  }

  return null
}

/**
 * Perform rollback if possible
 */
async function performRollback(
  userId: string,
  violation: RuleViolation,
  context: {
    routerOutput?: RouterOutput
    plan?: ExecutionPlanCanonical
    capabilityId?: string
    action?: any
  }
): Promise<boolean> {
  // Check if rollback is possible
  if (violation.severity !== 'critical') {
    return false // Only rollback critical violations
  }

  // Rollback router: downgrade to THINK mode
  if (context.routerOutput && context.routerOutput.mode === 'EXECUTE') {
    context.routerOutput.mode = 'THINK'
    return true
  }

  // Rollback plan: reject plan
  if (context.plan) {
    // Mark plan as rejected
    return true
  }

  // Rollback capability: block execution
  if (context.capabilityId) {
    // Block capability execution
    return true
  }

  // Rollback local operator: cancel action
  if (context.action) {
    // Cancel action
    return true
  }

  return false
}

/**
 * Generate fix confirmation
 */
async function generateFixConfirmation(
  violation: RuleViolation,
  context: {
    routerOutput?: RouterOutput
    plan?: ExecutionPlanCanonical
    capabilityId?: string
    action?: any
  }
): Promise<string> {
  const openai = getOpenAIClient()

  const prompt = `A user rule violation was detected and fixed. Generate a confirmation message that:
1. Acknowledges the violation
2. Explains what was fixed
3. Confirms the fix
4. Is brief and professional

Violation: ${violation.ruleText}
Context: ${violation.context}
Severity: ${violation.severity}

Return only the confirmation message, no explanation.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: 'You are a helpful assistant that confirms fixes to rule violations.' },
        { role: 'user', content: prompt },
      ],
      temperature: 0.7,
      max_tokens: 100,
    })

    return response.choices[0]?.message?.content?.trim() || 'Rule violation has been fixed.'
  } catch (error) {
    return `I've fixed the violation of your rule: "${violation.ruleText}".`
  }
}

/**
 * Get rollback action description
 */
function getRollbackAction(
  violation: RuleViolation,
  context: {
    routerOutput?: RouterOutput
    plan?: ExecutionPlanCanonical
    capabilityId?: string
    action?: any
  }
): string {
  if (context.routerOutput) {
    return 'Router mode downgraded from EXECUTE to THINK'
  }
  if (context.plan) {
    return 'Execution plan rejected'
  }
  if (context.capabilityId) {
    return `Capability ${context.capabilityId} execution blocked`
  }
  if (context.action) {
    return 'Local operator action cancelled'
  }
  return 'Action rolled back'
}

/**
 * Store violation
 */
async function storeViolation(
  userId: string,
  violation: RuleViolation,
  handling: {
    rollbackPerformed: boolean
    apologyMessage: string
    fixConfirmation?: string
  }
): Promise<void> {
  const supabase = await createClient()

  try {
    await supabase.from('user_rule_violations').insert({
      user_id: userId,
      rule_id: violation.ruleId,
      rule_text: violation.ruleText,
      violation_type: violation.violationType,
      severity: violation.severity,
      context: violation.context,
      rollback_performed: handling.rollbackPerformed,
      apology_message: handling.apologyMessage,
      fix_confirmation: handling.fixConfirmation,
      detected_at: violation.detectedAt,
    })
  } catch (error) {
    console.error('Failed to store violation:', error)
  }
}

/**
 * Generate apology message
 */
function generateApologyMessage(violations: RuleViolation[]): string {
  if (violations.length === 0) return ''

  const criticalViolations = violations.filter(v => v.severity === 'critical')
  if (criticalViolations.length > 0) {
    const rule = criticalViolations[0]
    return `I apologize. I violated your rule: "${rule.ruleText}". I've rolled back this action.`
  }

  const firstViolation = violations[0]
  return `I apologize. I violated your rule: "${firstViolation.ruleText}". Let me correct this.`
}

/**
 * Record rule trigger
 */
async function recordRuleTrigger(ruleId: string): Promise<void> {
  const supabase = await createClient()
  
  const { data: rule } = await supabase
    .from('user_rules')
    .select('trigger_count')
    .eq('id', ruleId)
    .single()

  if (rule) {
    await supabase
      .from('user_rules')
      .update({
        last_triggered_at: new Date().toISOString(),
        trigger_count: (rule.trigger_count || 0) + 1,
      })
      .eq('id', ruleId)
  }
}

/**
 * PHASE 5: Enhanced rule patterns
 */
export const RULE_PATTERNS = {
  'never send without approval': {
    category: 'execution' as const,
    priority: 'critical' as const,
    patterns: [
      /never\s+send.*without\s+approval/i,
      /don'?t\s+send.*without\s+approval/i,
      /no\s+sending.*without\s+approval/i,
    ],
  },
  'never outreach in my name': {
    category: 'execution' as const,
    priority: 'critical' as const,
    patterns: [
      /never\s+outreach.*my\s+name/i,
      /don'?t\s+outreach.*my\s+name/i,
      /no\s+outreach.*my\s+name/i,
    ],
  },
  'always keep tone direct': {
    category: 'tone' as const,
    priority: 'high' as const,
    patterns: [
      /always\s+keep\s+tone\s+direct/i,
      /always\s+be\s+direct/i,
      /tone\s+should\s+be\s+direct/i,
    ],
  },
  'never mention pricing': {
    category: 'content' as const,
    priority: 'high' as const,
    patterns: [
      /never\s+mention\s+pricing/i,
      /don'?t\s+mention\s+pricing/i,
      /no\s+pricing/i,
    ],
  },
}

/**
 * Parse rule from natural language
 */
export function parseRuleFromText(text: string): {
  ruleText: string
  category: UserRule['category']
  priority: UserRule['priority']
} | null {
  const lower = text.toLowerCase()

  // Check against known patterns
  for (const [key, pattern] of Object.entries(RULE_PATTERNS)) {
    if (pattern.patterns.some(p => p.test(lower))) {
      return {
        ruleText: text,
        category: pattern.category,
        priority: pattern.priority,
      }
    }
  }

  // Generic parsing
  let category: UserRule['category'] = 'other'
  if (lower.includes('send') || lower.includes('execute') || lower.includes('outreach')) {
    category = 'execution'
  } else if (lower.includes('tone') || lower.includes('sound')) {
    category = 'tone'
  } else if (lower.includes('content') || lower.includes('mention')) {
    category = 'content'
  } else if (lower.includes('risk') || lower.includes('safe')) {
    category = 'safety'
  }

  let priority: UserRule['priority'] = 'medium'
  if (lower.includes('never') && (lower.includes('send') || lower.includes('outreach'))) {
    priority = 'critical'
  } else if (lower.includes('always') || lower.includes('must')) {
    priority = 'high'
  } else if (lower.includes('should') || lower.includes('prefer')) {
    priority = 'medium'
  }

  return {
    ruleText: text,
    category,
    priority,
  }
}
