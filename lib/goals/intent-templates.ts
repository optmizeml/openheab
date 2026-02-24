/**
 * ExecutionOS v3.4 — Intent templates per goal type. Deterministic. No AI.
 */

export type GoalType =
  | 'billing_access'
  | 'support_resolution'
  | 'deployment_health'
  | 'lead_response'
  | 'custom'

export interface IntentTemplate {
  template_id: string
  subject_type: string
  intent_type: 'maintain' | 'complete' | 'monitor' | 'guard'
  description: string
}

const TEMPLATES: Record<GoalType, IntentTemplate[]> = {
  billing_access: [
    { template_id: 'maintain_billing_alignment', subject_type: 'billing_profile', intent_type: 'maintain', description: 'maintain billing_profile alignment' },
    { template_id: 'monitor_subscription_cancellations', subject_type: 'subscription', intent_type: 'monitor', description: 'monitor subscription cancellations' },
    { template_id: 'guard_failed_payments_access', subject_type: 'billing_profile', intent_type: 'guard', description: 'guard against failed payments with active access' },
  ],
  support_resolution: [
    { template_id: 'complete_support_ticket', subject_type: 'ticket', intent_type: 'complete', description: 'handle new support tickets fully' },
    { template_id: 'maintain_ticket_sla', subject_type: 'ticket', intent_type: 'maintain', description: 'maintain ticket SLA' },
  ],
  deployment_health: [
    { template_id: 'maintain_deployment_health', subject_type: 'deployment', intent_type: 'maintain', description: 'keep deployments live' },
    { template_id: 'monitor_deployment_status', subject_type: 'deployment', intent_type: 'monitor', description: 'monitor deployment status' },
  ],
  lead_response: [
    { template_id: 'complete_lead_response', subject_type: 'lead', intent_type: 'complete', description: 'never miss high-priority leads' },
    { template_id: 'monitor_lead_priority', subject_type: 'lead', intent_type: 'monitor', description: 'monitor lead priority' },
  ],
  custom: [
    { template_id: 'maintain_generic', subject_type: 'execution_reference', intent_type: 'maintain', description: 'maintain goal outcome' },
  ],
}

export function getIntentTemplatesForGoalType(goalType: GoalType): IntentTemplate[] {
  return TEMPLATES[goalType] ?? TEMPLATES.custom
}

export function getIntentTemplate(goalType: GoalType, templateId: string): IntentTemplate | null {
  const list = getIntentTemplatesForGoalType(goalType)
  return list.find((t) => t.template_id === templateId) ?? null
}
