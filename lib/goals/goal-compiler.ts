/**
 * ExecutionOS v3.4 — Goal compiler. Deterministic mapping from text to goal_type and intent templates.
 */

export type GoalType =
  | 'billing_access'
  | 'support_resolution'
  | 'deployment_health'
  | 'lead_response'
  | 'custom'

export type LifeAreaType = 'work' | 'personal' | 'finance' | 'support'

export interface CompiledGoal {
  goal_type: GoalType
  life_area: LifeAreaType
  required_intent_templates: string[]
}

const BILLING_PATTERNS = /every paying customer|paying customer.*access|billing.*access|subscription.*access|ensure.*access/i
const SUPPORT_PATTERNS = /support tickets?|handle.*ticket|new support|ticket.*fully|resolve.*ticket/i
const DEPLOYMENT_PATTERNS = /deployments?|deploy.*live|keep.*deploy|deployment.*health/i
const LEAD_PATTERNS = /leads?|high-priority lead|never miss.*lead|lead response/i

/**
 * Deterministic mapping: text → goal_type, life_area, required_intent_templates.
 */
export function compileGoal(text: string): CompiledGoal {
  const t = (text || '').trim().toLowerCase()
  if (BILLING_PATTERNS.test(t)) {
    return {
      goal_type: 'billing_access',
      life_area: 'finance',
      required_intent_templates: ['maintain_billing_alignment', 'monitor_subscription_cancellations', 'guard_failed_payments_access'],
    }
  }
  if (SUPPORT_PATTERNS.test(t)) {
    return {
      goal_type: 'support_resolution',
      life_area: 'support',
      required_intent_templates: ['complete_support_ticket', 'maintain_ticket_sla'],
    }
  }
  if (DEPLOYMENT_PATTERNS.test(t)) {
    return {
      goal_type: 'deployment_health',
      life_area: 'work',
      required_intent_templates: ['maintain_deployment_health', 'monitor_deployment_status'],
    }
  }
  if (LEAD_PATTERNS.test(t)) {
    return {
      goal_type: 'lead_response',
      life_area: 'work',
      required_intent_templates: ['complete_lead_response', 'monitor_lead_priority'],
    }
  }
  return {
    goal_type: 'custom',
    life_area: 'work',
    required_intent_templates: ['maintain_generic'],
  }
}
