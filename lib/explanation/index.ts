/**
 * SELF-EXPLAINING SYSTEM LAYER
 * 
 * Unified explanation engine that answers:
 * 1. What happened
 * 2. Why it happened
 * 3. What will happen next
 * 4. Who is responsible
 */

import type { OperationalState } from '@/lib/standard/state-primitive'
import { translateReason, getReasonExplanation } from './reason-translator'
import { predictOutcome } from './outcome-predictor'
import { determineResponsibility } from './responsibility'
import { buildExplanation, type Explanation } from './types'

export type { Explanation } from './types'
export type { Responsibility } from './responsibility'
export { translateReason, getReasonExplanation } from './reason-translator'
export { predictOutcome } from './outcome-predictor'
export { determineResponsibility } from './responsibility'
export { buildExplanation } from './types'

/**
 * Generate complete explanation from execution context.
 */
export function explainExecution(params: {
  decisionCode: string | null | undefined
  reasonCode?: string | null
  operationalState?: OperationalState | null
  manualLoginRequired?: boolean
  whatHappened?: string // Optional custom "what" description
}): Explanation {
  const { decisionCode, reasonCode, operationalState, manualLoginRequired, whatHappened } = params

  // What happened
  const what = whatHappened || (decisionCode === 'enqueued' || decisionCode === 'queued' 
    ? 'Execution queued.'
    : decisionCode === 'blocked_by_scope' || decisionCode === 'skipped_by_contract' || decisionCode?.startsWith('blocked_')
    ? 'Execution paused.'
    : decisionCode === 'no_plan'
    ? 'No action needed.'
    : 'Execution status updated.')

  // Why it happened
  const why = translateReason(decisionCode, reasonCode)

  // What will happen next
  const next = predictOutcome(operationalState || null, decisionCode, reasonCode)

  // Who is responsible
  const responsibility = determineResponsibility(decisionCode, reasonCode, operationalState, manualLoginRequired)

  return buildExplanation({
    what,
    why,
    next,
    responsibility,
  })
}

/**
 * Generate explanation with reason codes included.
 */
export function explainExecutionWithCodes(params: {
  decisionCode: string | null | undefined
  reasonCode?: string | null
  operationalState?: OperationalState | null
  manualLoginRequired?: boolean
  whatHappened?: string
}): Explanation & { reason_code: string | null; reason_statement: string } {
  const explanation = explainExecution(params)
  const reasonExplanation = getReasonExplanation(params.decisionCode, params.reasonCode)

  return {
    ...explanation,
    ...reasonExplanation,
  }
}
