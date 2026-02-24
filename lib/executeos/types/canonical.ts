/**
 * Canonical Type Definitions - Single Source of Truth
 * 
 * All modules MUST import from here, not redefine types locally.
 * This prevents type drift and ensures consistency across the codebase.
 */

/**
 * Execution Mode - Canonical enum
 */
export type Mode = 'THINK' | 'PREPARE' | 'EXECUTE' | 'CLARIFY' | 'EXPLORE'

/**
 * Confidence - Structured confidence with reasons
 */
export interface Confidence {
  score: number // 0-1
  reasons: string[]
  model?: string // Which model provided this confidence
}

/**
 * Reasoning - Structured reasoning output
 */
export interface Reasoning {
  short: string // One-line summary
  bullets?: string[] // Detailed reasoning points
}

/**
 * Risk Level - Canonical risk classification
 */
export type RiskLevel = 'low' | 'medium' | 'high' | 'critical'

/**
 * Domain - Canonical domain classification
 */
export type Domain = 
  | 'sales'
  | 'admin'
  | 'recruiting'
  | 'client_acquisition'
  | 'content'
  | 'personal'
  | 'work'
  | 'school'
  | 'home'
  | 'life'
  | 'business'
  | 'research'
  | 'ops'
  | 'job'
  | 'other'

/**
 * Clarification Chip - User choice option
 */
export interface ClarificationChip {
  label: string
  value: string
  explanation?: string
}

/**
 * Clarification - User clarification request
 */
export interface Clarification {
  question: string
  chips: ClarificationChip[]
}

/**
 * Execution Metadata - Execution permission and likelihood
 */
export interface ExecutionMetadata {
  allowed: boolean
  likelihood?: number // 0-1, probability of execution
  blockers?: string[] // What's blocking execution
}

/**
 * Risk Metadata - Risk assessment details
 */
export interface RiskMetadata {
  level: RiskLevel
  reasons: string[]
}

/**
 * Intent Metadata - Extracted intent information
 */
export interface IntentMetadata {
  verbs?: string[]
  targets?: string[]
}

/**
 * Router Output - Canonical router output shape
 * This is the SINGLE SOURCE OF TRUTH for router outputs
 */
export interface RouterOutputCanonical {
  mode: Mode
  domain: Domain
  confidence: Confidence
  needsClarification: boolean
  clarification?: Clarification
  risk?: RiskMetadata
  execution?: ExecutionMetadata
  intent?: IntentMetadata
  reasoning?: Reasoning
}

/**
 * Event Kind - Canonical event types
 */
export type EventKindCanonical =
  | 'action'
  | 'result'
  | 'error'
  | 'metric'
  | 'info'
  | 'warning'
  | 'intent_received'
  | 'intent_receipt'
  | 'plan_preview'
  | 'first_draft'
  | 'plan_generated'
  | 'plan_step_created'
  | 'plan_step_started'
  | 'step_contract'
  | 'plan_step_completed'
  | 'plan_step_simulated'
  | 'plan_step_failed'
  | 'STEP_SKIPPED_IDEMPOTENT'
  | 'integration_required'
  | 'user_input_requested'
  | 'execution_preview'
  | 'execution_paused'
  | 'plan_mismatch'
  | 'execution_resumed'
  | 'execution_completed'
  | 'deliverable_created'
  | 'upgrade_required'
  | 'rate_limited'
  | 'cap_reached'
  | 'leads_imported'
  | 'leads_deduped'
  | 'lead_search_started'
  | 'lead_found'
  | 'leads_sourced'
  | 'step_paused'
  | 'assisted_execute_ready'
  | 'browser_operator_ready'
  | 'business_profile_created'
  | 'icp_defined'
  | 'acquisition_strategy_selected'
  | 'leads_filtered'
  | 'leads_qualified_for_outreach'
  | 'outreach_started'
  | 'escalation_triggered'
  | 'escalation_channel_selected'
  | 'lead_qualified'
  | 'deal_closed'
  | 'capacity_reached'
  | 'acquisition_paused'
  | 'acquisition_resumed'
  | 'strategy_optimized'
  | 'responsibility_created'
  | 'state_transitioned'
  | 'stop_condition_met'
  | 'negative_intelligence_triggered'
  | 'outcome_verified'
  | 'NEEDS_USER_ACTION'

/**
 * Plan Step Kind - Type of step
 */
export type PlanStepKind = 'cognitive' | 'research' | 'external_action'

/**
 * Plan Step - Canonical plan step shape
 */
export interface PlanStepCanonical {
  id: string
  title: string
  description?: string
  kind: PlanStepKind
  risk: RiskLevel
  requiresApproval: boolean
  integration?: string
  action?: {
    type: string
    payload: unknown
  }
  dependencies?: string[] // Step IDs that must complete first
  estimatedDuration?: number // seconds
}

/**
 * Execution Plan - Canonical execution plan shape
 */
export interface ExecutionPlanCanonical {
  steps: PlanStepCanonical[]
  estimatedTotalDuration?: number
  requiredIntegrations?: string[]
  canExecuteFully?: boolean
  simulationCount?: number
}

/**
 * Actionability - How actionable the request is
 */
export type Actionability = 
  | 'pure_content'      // Pure content generation, no planning needed
  | 'plan_only'         // Planning/drafting, no execution
  | 'requires_external_action' // Needs real-world actions
