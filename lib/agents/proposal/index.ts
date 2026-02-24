/**
 * TAPL (Trustworthy Agent Proposal Layer)
 * 
 * Advisory planning only. Cannot bypass protocol gates.
 */

export type {
  ProposedPlan,
  ProposalContext,
  ProposalDecision,
  ProposalRationaleCode,
  ProposalRejectionRiskCode,
  ProposalRejectionReasonCode,
} from './types'

export { proposePlans } from './proposal-engine'
export { validateProposedPlan, type ValidationResult } from './proposal-validator'
