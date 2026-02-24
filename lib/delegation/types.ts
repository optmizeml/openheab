/**
 * MDCE — Multi-Step Delegated Completion Engine types
 */

import type { AttentionLevel } from '@/lib/attention/attention-level'
import type { OperationalState } from '@/lib/standard/state-primitive'

export type DelegatedSessionStatus = 'active' | 'paused' | 'completed' | 'blocked' | 'expired'

export interface DelegatedCompletionSessionRow {
  id: string
  organization_id: string
  subject_type: string
  subject_fingerprint: string
  intent_id: string | null
  status: DelegatedSessionStatus
  attention_level_snapshot: AttentionLevel
  last_progress_at: string | null
  next_check_at: string
  completion_goal_state: string
  max_lifetime_hours: number
  created_at: string
  updated_at: string
}

export type ProgressDecision =
  | 'no_action'
  | 'check_later'
  | 'execute_next_step'
  | 'finalize'
  | 'block_permanently'

/** Gate check results from cron (no PII). */
export interface DelegationGateChecks {
  contractOk: boolean
  guardianOk: boolean
  safeModeAllows: boolean
  scopesAllow: boolean
  budgetAllows: boolean
  sloAllows: boolean
  circuitBreakerClosed: boolean
  killSwitchOk: boolean
}
