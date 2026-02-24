/**
 * ExecutionOS V5 — Agent proposal types. Strict shapes only. Never execute directly.
 */

export interface SubjectProposal {
  type: string
  fingerprint?: string
}

export interface ReferenceProposal {
  reference: string
}

export interface ActionStepProposal {
  actionKey: string
  plane_hint: 'connectors' | 'sidecar' | 'runtime_node' | 'browser'
  payload: Record<string, unknown>
  nonDestructiveOnly: boolean
  requiresUser: boolean
}

export interface CommandProposal {
  goal: string
  subject: SubjectProposal | ReferenceProposal | null
  systems: string[]
  risk_level: 'low' | 'medium' | 'high'
  approval_mode: 'auto' | 'confirm_once' | 'always_confirm'
  steps: ActionStepProposal[]
  notes: string[]
}

export const GOAL_MAX_LEN = 80
export const NOTES_MAX = 5
