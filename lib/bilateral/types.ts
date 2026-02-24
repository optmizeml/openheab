/**
 * BILATERAL TRUST NETWORK — Types
 */

export type RelationshipType = 'vendor' | 'customer' | 'partner' | 'platform'
export type TrustMode = 'observe' | 'assist' | 'enforce'
export type FallbackMode = 'manual_review' | 'executionos_final'

export type SubjectType =
  | 'invoice'
  | 'subscription'
  | 'refund'
  | 'contract'
  | 'account_status'
  | 'service_access'

export type AutoAcceptAction = 'pay_invoice' | 'close_ticket' | 'grant_access' | 'approve_refund' | 'cancel_subscription'

export interface CounterpartyLink {
  id: string
  orgAId: string
  orgBId: string
  relationshipType: RelationshipType
  trustMode: TrustMode
  createdAt: Date
  updatedAt: Date
}

export interface SharedSubject {
  id: string
  counterpartyLinkId: string
  subjectType: SubjectType
  subjectFingerprint: string
  authoritativeStateId: string | null
  lastSyncedAt: Date | null
  createdAt: Date
  updatedAt: Date
}

export interface StateAcceptancePolicy {
  id: string
  organizationId: string
  subjectType: SubjectType
  minimumConfidence: number
  acceptedFromExecutionos: boolean
  autoAcceptActions: AutoAcceptAction[]
  createdAt: Date
  updatedAt: Date
}

export interface BilateralConfirmation {
  id: string
  authoritativeStateId: string
  counterpartyLinkId: string
  orgAAction: string | null
  orgBAction: string | null
  confirmedAt: Date
  createdAt: Date
}

export interface DisputeOverrideRule {
  id: string
  organizationId: string
  subjectType: SubjectType
  fallbackMode: FallbackMode
  createdAt: Date
  updatedAt: Date
}
