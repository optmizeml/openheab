/**
 * AGENT PLANNER INTERFACE
 * 
 * Agents can propose plans, but never execute directly.
 * All execution remains kernel-governed.
 */

import type { OperationalState } from '@/lib/standard/state-primitive'
import type { ExecutionPlane } from '@/lib/execution/plan/plan-engine'

export interface PlannerInput {
  orgId: string
  subject: {
    type: string
    fingerprint: string
  }
  operationalState: OperationalState
  observedState?: {
    subjectType: string
    subjectFingerprint: string
    state: string
    executionEventId?: string
  }
  desiredEffect?: {
    actionKey: string
    payload?: Record<string, unknown>
    nonDestructiveOnly?: boolean
  }
  behaviorMode?: 'verify' | 'assisted' | 'passive' | 'delegated'
  availablePlanes: ExecutionPlane[]
  scopeAllowedPlanes: ExecutionPlane[]
  nonDestructiveOnly: boolean
}

export interface PlannerStep {
  actionKey: string
  payload: Record<string, unknown>
  nonDestructiveOnly: boolean
}

export interface PlannerOutput {
  proposedSteps: PlannerStep[]
  confidence: number // 0-1
  explanation: string // No PII
  plannerName: string
  plannerVersion: string
}

export interface Planner {
  name: string
  version: string
  plan(input: PlannerInput): Promise<PlannerOutput>
}
