/**
 * TAPL (Trustworthy Agent Proposal Layer) — Types
 * 
 * Proposal layer is "advisory planning only". It cannot bypass protocol gates.
 */

import type { ExecutionPlane, ExecutionPlanStep } from '@/lib/execution/plan/plan-engine'
import type { OperationalState } from '@/lib/standard/state-primitive'
import type { DiffResult } from '@/lib/reality/diff-engine'
import type { AttentionLevel } from '@/lib/attention/attention-level'
import type { ScopeBinding } from '@/lib/execution/scopes'

/**
 * Rationale codes for why a plan was proposed (deterministic enum).
 */
export type ProposalRationaleCode =
  | 'matches_skill'
  | 'non_destructive_preferred'
  | 'connector_stable'
  | 'avoids_manual_login'
  | 'uses_bindings'
  | 'repair_drift'
  | 'safe_fallback'

/**
 * Rejection risk codes (deterministic enum).
 */
export type ProposalRejectionRiskCode =
  | 'guardian_degraded'
  | 'safe_mode_active'
  | 'budget_near_limit'
  | 'slo_budget_breached'
  | 'provider_unhealthy'
  | 'tab_context_risk'
  | 'destructive_in_degraded'

/**
 * Proposed plan from proposal engine.
 */
export interface ProposedPlan {
  plane: ExecutionPlane
  steps: ExecutionPlanStep[]
  confidence: number // 0-1
  rationaleCodes: ProposalRationaleCode[]
  rejectionRiskCodes: ProposalRejectionRiskCode[]
  skillId?: string // If plan matches a skill
  skillName?: string
}

/**
 * Context for proposal generation.
 */
export interface ProposalContext {
  orgId: string
  subjectType: string
  subjectFingerprint: string
  behaviorMode: 'verify' | 'assisted' | 'passive' | 'delegated'
  attentionLevel: AttentionLevel
  operationalState: OperationalState | null
  intent?: {
    intentId: string
    desiredState: string
  } | null
  diffResult?: DiffResult | null
  bindings?: Record<string, string> // Subject bindings (provider, destination, etc.)
  availablePlanes: ExecutionPlane[]
  scopeAllowedPlanes: ExecutionPlane[]
  scopeBindings: ScopeBinding[]
  guardianMode: 'normal' | 'degraded' | 'unsafe' | 'halted'
  budgetsSummary?: {
    current: number
    limit: number
    metric: string
    percentUsed: number
  } | null
  providerHealth?: {
    provider: string
    circuitBreakerOpen: boolean
    needsReauth: boolean
  }[] | null
  tabContextHash?: string | null
  expectedTabContextHash?: string | null
  connectionId?: string | null
  runtimeNodeAvailable?: boolean
}

/**
 * Proposal decision after validation.
 */
export interface ProposalDecision {
  accepted: boolean
  rejectionReasonCode?: ProposalRejectionReasonCode
  rejectionReasonStatement?: string
  safeFallbackUsed: boolean
}

/**
 * Rejection reason codes (deterministic enum).
 */
export type ProposalRejectionReasonCode =
  | 'violates_contract_gate'
  | 'violates_guardian_gate'
  | 'violates_scope'
  | 'violates_budget'
  | 'violates_safe_mode'
  | 'provider_unhealthy'
  | 'tab_context_mismatch'
  | 'exceeds_step_limit'
  | 'contains_disallowed_action'
  | 'all_steps_filtered'
