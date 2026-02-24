/**
 * User Constitution Engine
 * 
 * PHASE D — USER CONSTITUTION ENGINE (HARD RULES)
 * 
 * Allows users to define absolute rules that override system behavior.
 */

import { createClient } from '@/lib/supabase/server'
import { RouterOutput } from './router'
import type { ExecutionPlanCanonical, PlanStepCanonical } from './types/canonical'

export interface UserRule {
  id: string
  userId: string
  ruleText: string
  category: 'execution' | 'content' | 'tone' | 'safety' | 'other'
  priority: 'critical' | 'high' | 'medium' | 'low'
  enabled: boolean
  version: number
  createdAt: string
  updatedAt: string
  lastTriggeredAt?: string
  triggerCount: number
}

export interface RuleViolation {
  ruleId: string
  ruleText: string
  violationType: 'execution' | 'content' | 'tone' | 'safety'
  severity: 'critical' | 'high' | 'medium' | 'low'
  context: string
  detectedAt: string
}

export interface RuleCheckResult {
  passed: boolean
  violations: RuleViolation[]
  shouldRollback: boolean
  apologyMessage?: string
}

/**
 * Create a new user rule
 */
export async function createUserRule(
  userId: string,
  ruleText: string,
  category: UserRule['category'] = 'other',
  priority: UserRule['priority'] = 'medium'
): Promise<UserRule> {
  const supabase = await createClient()

  const { data: newRule, error } = await supabase
    .from('user_rules')
    .insert({
      user_id: userId,
      rule_text: ruleText,
      category,
      priority,
      enabled: true,
      version: 1,
      trigger_count: 0,
    })
    .select()
    .single()

  if (error) {
    throw new Error(`Failed to create user rule: ${error.message}`)
  }

  return mapRuleFromDb(newRule!)
}

/**
 * Get all active rules for a user
 */
export async function getUserRules(userId: string): Promise<UserRule[]> {
  const supabase = await createClient()

  const { data: rules, error } = await supabase
    .from('user_rules')
    .select('*')
    .eq('user_id', userId)
    .eq('enabled', true)
    .order('priority', { ascending: false })

  if (error) {
    console.warn('Failed to get user rules:', error)
    return []
  }

  return (rules || []).map(mapRuleFromDb)
}

/**
 * Check if a plan violates any user rules
 */
export async function checkPlanAgainstRules(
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
    const violation = checkRuleViolation(rule, plan, routerOutput)
    if (violation) {
      violations.push(violation)
      await recordRuleTrigger(rule.id)
    }
  }

  const shouldRollback = violations.some(v => v.severity === 'critical') || violations.length > 0

  return {
    passed: violations.length === 0,
    violations,
    shouldRollback,
    apologyMessage: violations.length > 0 ? generateApologyMessage(violations) : undefined,
  }
}

/**
 * Check if content violates any user rules
 */
export async function checkContentAgainstRules(
  userId: string,
  content: string,
  routerOutput: RouterOutput
): Promise<RuleCheckResult> {
  const rules = await getUserRules(userId)
  if (rules.length === 0) {
    return { passed: true, violations: [], shouldRollback: false }
  }

  const violations: RuleViolation[] = []

  for (const rule of rules) {
    const violation = checkContentRuleViolation(rule, content, routerOutput)
    if (violation) {
      violations.push(violation)
      await recordRuleTrigger(rule.id)
    }
  }

  const shouldRollback = violations.some(v => v.severity === 'critical') || violations.length > 0

  return {
    passed: violations.length === 0,
    violations,
    shouldRollback,
    apologyMessage: violations.length > 0 ? generateApologyMessage(violations) : undefined,
  }
}

function checkRuleViolation(
  rule: UserRule,
  plan: ExecutionPlanCanonical,
  routerOutput: RouterOutput
): RuleViolation | null {
  const ruleLower = rule.ruleText.toLowerCase()

  if (rule.category === 'execution' || ruleLower.includes('never') && ruleLower.includes('send')) {
    if (ruleLower.includes('email') && ruleLower.includes('approval')) {
      const hasEmailAction = plan.steps.some((step: PlanStepCanonical) => {
        const capabilityId = step.action?.type || ''
        return capabilityId.includes('email.send')
      })
      if (hasEmailAction) {
        return {
          ruleId: rule.id,
          ruleText: rule.ruleText,
          violationType: 'execution',
          severity: rule.priority,
          context: 'Email sending action detected',
          detectedAt: new Date().toISOString(),
        }
      }
    }
  }

  return null
}

function checkContentRuleViolation(
  rule: UserRule,
  content: string,
  routerOutput: RouterOutput
): RuleViolation | null {
  const ruleLower = rule.ruleText.toLowerCase()
  const contentLower = content.toLowerCase()

  if (rule.category === 'tone' || ruleLower.includes('never') && ruleLower.includes('sound')) {
    if (ruleLower.includes('salesy') || ruleLower.includes('sales')) {
      const salesyPatterns = [
        /(?:limited time|act now|buy now|special offer|discount|deal|sale)/i,
        /(?:don't miss|exclusive|urgent|hurry)/i,
      ]
      if (salesyPatterns.some(pattern => pattern.test(content))) {
        return {
          ruleId: rule.id,
          ruleText: rule.ruleText,
          violationType: 'tone',
          severity: rule.priority,
          context: 'Salesy language detected',
          detectedAt: new Date().toISOString(),
        }
      }
    }
  }

  if (rule.category === 'content') {
    if (ruleLower.includes('oversimplify')) {
      const simplePatterns = [/(?:it's easy|just|simply|basically|that's it)/i]
      if (simplePatterns.some(pattern => pattern.test(content)) && content.length < 100) {
        return {
          ruleId: rule.id,
          ruleText: rule.ruleText,
          violationType: 'content',
          severity: rule.priority,
          context: 'Oversimplified content detected',
          detectedAt: new Date().toISOString(),
        }
      }
    }
  }

  return null
}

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

export async function disableUserRule(userId: string, ruleId: string): Promise<void> {
  const supabase = await createClient()
  await supabase
    .from('user_rules')
    .update({ enabled: false })
    .eq('id', ruleId)
    .eq('user_id', userId)
}

export async function deleteUserRule(userId: string, ruleId: string): Promise<void> {
  const supabase = await createClient()
  await supabase
    .from('user_rules')
    .delete()
    .eq('id', ruleId)
    .eq('user_id', userId)
}

function mapRuleFromDb(row: any): UserRule {
  return {
    id: row.id,
    userId: row.user_id,
    ruleText: row.rule_text,
    category: row.category,
    priority: row.priority,
    enabled: row.enabled,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastTriggeredAt: row.last_triggered_at,
    triggerCount: row.trigger_count || 0,
  }
}

export function extractRuleFromMessage(message: string): {
  hasRule: boolean
  ruleText?: string
  category?: UserRule['category']
  priority?: UserRule['priority']
} {
  const lower = message.toLowerCase()
  const rulePatterns = [
    /(?:never|always|don'?t|do not)\s+([^\.]+)/i,
    /(?:rule|constitution):\s*([^\.]+)/i,
  ]

  for (const pattern of rulePatterns) {
    const match = lower.match(pattern)
    if (match) {
      const ruleText = match[0].trim()
      
      let category: UserRule['category'] = 'other'
      if (ruleText.includes('send') || ruleText.includes('execute')) {
        category = 'execution'
      } else if (ruleText.includes('sound') || ruleText.includes('tone')) {
        category = 'tone'
      } else if (ruleText.includes('simplify') || ruleText.includes('content')) {
        category = 'content'
      } else if (ruleText.includes('risk') || ruleText.includes('safe')) {
        category = 'safety'
      }

      let priority: UserRule['priority'] = 'medium'
      if (ruleText.includes('critical') || ruleText.includes('must')) {
        priority = 'critical'
      } else if (ruleText.includes('important') || ruleText.includes('high')) {
        priority = 'high'
      }

      return { hasRule: true, ruleText, category, priority }
    }
  }

  return { hasRule: false }
}
