/**
 * ECONOMIC LOCK-IN LAYER — Authority types
 */

export type SubjectType =
  | 'invoice'
  | 'subscription'
  | 'refund'
  | 'contract'
  | 'account_status'
  | 'service_access'

export type AuthoritativeStateValue = 'valid' | 'invalid' | 'pending' | 'unknown' | 'revoked'

export type IntendedAction = 'pay' | 'renew' | 'grant_access' | 'close_ticket' | 'cancel' | 'refund' | 'approve'

export type AuthorityDecision = 'allow' | 'deny' | 'review'

export type RiskLevel = 'low' | 'medium' | 'high' | 'critical'

export interface AuthoritativeState {
  id: string
  organizationId: string
  subjectType: SubjectType
  subjectFingerprint: string
  state: AuthoritativeStateValue
  confidence: number
  verifiedAt: Date
  expiresAt?: Date
  verificationBasisJson: Record<string, unknown>
  createdAt: Date
  updatedAt: Date
}

export interface AuthorityCheckInput {
  organizationId: string | null
  subjectType: SubjectType
  subjectFingerprint: string
  intendedAction: IntendedAction
}

export type OperationalValidityState = 'valid' | 'provisionally_valid' | 'invalid' | 'unknown' | 'revoked'
/** Header value for X-ExecutionOS-Consequence */
export type ConsequenceMode = 'none' | 'reversible' | 'dispute_risk' | 'liability_risk'

export interface AuthorityCheckOutput {
  decision: AuthorityDecision
  riskLevel: RiskLevel
  confidence: number
  reasonCode: string
  reason?: string
  /** EEL: operational validity and consequence for response headers */
  operationalValidity?: OperationalValidityState
  consequence?: ConsequenceMode
  /** INVARIANT B: State ID for contradiction conflict_basis */
  stateId?: string
}

export interface VerificationBasisSummary {
  independenceClasses: string[]
  classCount: number
  verificationMethods?: string[]
  confidence?: number
  verificationStrength?: number
  historicalAccuracy?: number
  networkConsensus?: number
  blueprintReliability?: number
  trustTier?: number
}
