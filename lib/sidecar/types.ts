/**
 * SIDECAR — Types for browser/desktop execution mesh
 */

import type { OperationalState } from '@/lib/standard/state-primitive'

/** Navigate step: route hints only (no credentials) */
export interface NavigateStep {
  type: 'navigate'
  urlHint?: string
  routeHint?: string
}

/** Find landmarks on page (existing landmark model) */
export interface FindLandmarksStep {
  type: 'findLandmarks'
  roles?: string[]
}

/** Resilient selector strategy (from selector-engine); content runner tries in order. */
export interface SelectorStrategy {
  kind: 'aria-label' | 'role' | 'data-testid' | 'text'
  selector: string
  confidence: number
}

/** Bounded UI actions: click, type (non-credential), select */
export interface ClickStep {
  type: 'click'
  selector: string
  landmarkId?: string
  selectorStrategies?: SelectorStrategy[]
}

export interface TypeStep {
  type: 'type'
  selector: string
  value: string
  landmarkId?: string
  selectorStrategies?: SelectorStrategy[]
  /** If true, do not execute — treat as password; emit manual_login_required */
  isCredentialField?: boolean
}

export interface SelectStep {
  type: 'select'
  selector: string
  value: string
  landmarkId?: string
  selectorStrategies?: SelectorStrategy[]
}

export interface AssertStep {
  type: 'assert'
  selector: string
  expectedText?: string
  expectedVisible?: boolean
}

export type BrowserActionStep =
  | NavigateStep
  | FindLandmarksStep
  | ClickStep
  | TypeStep
  | SelectStep
  | AssertStep

/** Plan sent to sidecar; no credentials, no password fields */
export interface BrowserActionPlan {
  planId: string
  subjectType: string
  subjectFingerprint: string
  steps: BrowserActionStep[]
  executionEventId?: string
  verifyUrl?: string
}

/** Sidecar plan response: OperationalState only on protocol surface; internal may include plan */
export interface SidecarPlanResponse {
  state: OperationalState
  plan?: BrowserActionPlan
}
