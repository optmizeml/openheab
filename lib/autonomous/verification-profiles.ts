/**
 * OPERATOR CORE PERFECTION — Goal-aware verification defaults
 * Verification profiles per goalType for required sources and independence classes.
 */

import type { IndependenceClass } from './verification-independence'

export type GoalVerificationProfileKey = 'COMMERCE' | 'FINANCE_OPS' | 'SUPPORT' | 'DEFAULT'

export interface VerificationProfileRule {
  sourceType: string
  independenceClass: IndependenceClass
  required: boolean
  /** e.g. "email if connected" */
  condition?: string
}

const PROFILES: Record<GoalVerificationProfileKey, VerificationProfileRule[]> = {
  COMMERCE: [
    { sourceType: 'interface_state', independenceClass: 'ui_state', required: true },
    { sourceType: 'future_state_check', independenceClass: 'time_delayed_recheck', required: true },
    { sourceType: 'email_received', independenceClass: 'out_of_band_message', required: false, condition: 'if_connected' },
    { sourceType: 'document_proof', independenceClass: 'artifact', required: false, condition: 'email_confirmation' },
  ],
  FINANCE_OPS: [
    { sourceType: 'document_proof', independenceClass: 'artifact', required: true },
    { sourceType: 'interface_state', independenceClass: 'ui_state', required: true },
    { sourceType: 'email_received', independenceClass: 'out_of_band_message', required: false, condition: 'if_connected' },
  ],
  SUPPORT: [
    { sourceType: 'email_received', independenceClass: 'out_of_band_message', required: true },
    { sourceType: 'interface_state', independenceClass: 'ui_state', required: true },
    { sourceType: 'counterparty_ack', independenceClass: 'counterparty_ack', required: false },
  ],
  DEFAULT: [
    { sourceType: 'interface_state', independenceClass: 'ui_state', required: true },
    { sourceType: 'future_state_check', independenceClass: 'time_delayed_recheck', required: true },
  ],
}

const GOAL_TYPE_TO_PROFILE: Record<string, GoalVerificationProfileKey> = {
  cancel_subscription: 'COMMERCE',
  download_invoice: 'FINANCE_OPS',
  request_refund: 'FINANCE_OPS',
  refund_follow_up: 'FINANCE_OPS',
  verify_account: 'SUPPORT',
  support_ticket: 'SUPPORT',
  custom: 'DEFAULT',
}

/**
 * Get verification profile for goal type. Used by finalizeRun and operator core.
 */
export function getVerificationProfileForGoalType(goalType: string): VerificationProfileRule[] {
  const key = GOAL_TYPE_TO_PROFILE[goalType] ?? 'DEFAULT'
  return PROFILES[key]
}

/**
 * Build required independence classes for a goal type (for scheduling time_delayed_recheck when only ui_state).
 */
export function getRequiredIndependenceClassesForGoalType(goalType: string): IndependenceClass[] {
  const profile = getVerificationProfileForGoalType(goalType)
  return [...new Set(profile.map((p) => p.independenceClass))]
}
