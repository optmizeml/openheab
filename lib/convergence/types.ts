/**
 * ECOSYSTEM CONVERGENCE LAYER — Type Definitions
 */

export type AuthorityStage = 'advisory' | 'blocking' | 'native'
export type ExecutionMode = 'assist' | 'execute' | 'enforce' | 'native_required'
export type SystemMode = 'active' | 'passive'
export type ParticipationClass = 'native' | 'connected' | 'unverified' | 'adversarial'

export interface ConvergencePolicy {
  required: boolean
  gateMode: boolean
  authorityStage: AuthorityStage
  executionMode: ExecutionMode
  systemModeTarget: SystemMode
  penalties: {
    fastPathDisabled: boolean
    verificationClassIncrease: number
    settlementDelayBias: number // Additional hours before irreversible
  }
  reasonCodes: string[]
  effectiveAt: string
  reviewAt?: string
}

export interface ConvergenceMetrics {
  compliance_rate: number // Gate tokens used when required
  counterfactual_execution_count: number // must_rely ignored
  bypassed_executionos_count: number // Delegated workflow ignored
  contradictions_30d: number
  settlement_finality_mix: {
    soft: number
    firm: number
    irreversible: number
  }
  settlement_pending_over_10m: number
  divergence_count: number
  reliance_window_violations: number
  preparation_divergences: number // safe_to_prepare wrong events
  delivery_failure_rate: number
  participation_class: ParticipationClass
  operational_cost_estimate: number
  reputation_score: number
  compatibility_score: number
  current_workflow_requirement_state: {
    required: boolean
    gateMode: boolean
    authority_stage: AuthorityStage
    execution_mode: ExecutionMode
  }
  system_mode_preference: SystemMode
  must_rely_events_30d: number
}
