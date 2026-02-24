/**
 * CODC — Cross-Organization Delegated Coordination types
 */

export type CoordinationLevel = 'isolated' | 'observed' | 'aligned' | 'synchronized'

export interface CrossOrgSubjectRow {
  subject_hash: string
  first_seen_at: string
  last_activity_at: string
  coordination_level: CoordinationLevel
  org_count: number
  recent_conflict_count: number
  recent_confirmation_count: number
  updated_at: string
}

export interface CrossOrgParticipantRow {
  subject_hash: string
  organization_id_hash: string
  behavior_mode_snapshot: 'observe' | 'assist' | 'rely' | 'delegate'
  last_confirmation_at: string | null
  last_conflict_at: string | null
  confidence_score: number
  created_at: string
  updated_at: string
}

export interface CoordinationDecision {
  shouldDelayExecution: boolean
  safeToProceed: boolean
  recommendedWaitMs: number
  coordinationReasonCode: string
}
