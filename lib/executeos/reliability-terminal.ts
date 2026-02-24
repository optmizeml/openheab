/**
 * Super Reliability: terminal states and proof enforcement.
 * Every run MUST end in exactly one of these.
 */

export type TerminalState =
  | 'COMPLETE_WITH_PROOF'
  | 'NEEDS_VERIFICATION'
  | 'NEEDS_YOU'
  | 'FAILED'

export const TERMINAL_STATES: TerminalState[] = [
  'COMPLETE_WITH_PROOF',
  'NEEDS_VERIFICATION',
  'NEEDS_YOU',
  'FAILED',
]

/** Actions that are side effects and require proof */
export const SIDE_EFFECT_ACTIONS = new Set([
  'send',
  'create',
  'update',
  'submit',
  'purchase',
  'message',
  'write',
  'delete',
  'external_action',
])

export type ProofAnchorType =
  | 'external_id'
  | 'url'
  | 'screenshot_ref'
  | 'receipt_ref'
  | 'server_confirmation'
  | 'state_diff'

/** Check if an action type is a side effect */
export function isSideEffectAction(actionType: string): boolean {
  if (!actionType || typeof actionType !== 'string') return false
  const lower = actionType.toLowerCase()
  return SIDE_EFFECT_ACTIONS.has(lower) || SIDE_EFFECT_ACTIONS.has(actionType)
}

/** Check if data contains at least one proof anchor (including browser proof) */
export function hasProofAnchor(data: Record<string, unknown> | null | undefined): boolean {
  if (!data || typeof data !== 'object') return false
  const anchorKeys = [
    'external_id',
    'url',
    'screenshot_ref',
    'receipt_ref',
    'server_confirmation',
    'state_diff',
    'messageId',
    'eventId',
    'stripeEventId',
    'screenshot',
    'dom',
    'proofAnchors',
  ]
  for (const key of anchorKeys) {
    if (data[key] != null && data[key] !== '') return true
  }
  if (Array.isArray(data.anchors) && (data.anchors as unknown[]).length > 0) return true
  if (Array.isArray(data.proof_anchors) && (data.proof_anchors as unknown[]).length > 0) return true
  return false
}

export interface CompletionDecision {
  terminal: TerminalState
  verification_instructions?: string
  proof_anchor_count: number
  side_effect_count: number
}

/**
 * Decide terminal state from execution result.
 * IF side_effect_count > 0 AND proof_anchor_count === 0 → NEEDS_VERIFICATION
 * IF proof_anchor_count > 0 → COMPLETE_WITH_PROOF
 * IF paused for user → NEEDS_YOU (caller sets)
 * IF error → FAILED (caller sets)
 */
export function decideTerminalState(
  sideEffectCount: number,
  proofAnchorCount: number,
  options?: { paused?: boolean; error?: boolean }
): CompletionDecision {
  if (options?.error) {
    return {
      terminal: 'FAILED',
      proof_anchor_count: proofAnchorCount,
      side_effect_count: sideEffectCount,
    }
  }
  if (options?.paused) {
    return {
      terminal: 'NEEDS_YOU',
      proof_anchor_count: proofAnchorCount,
      side_effect_count: sideEffectCount,
    }
  }
  if (sideEffectCount > 0 && proofAnchorCount === 0) {
    return {
      terminal: 'NEEDS_VERIFICATION',
      verification_instructions: 'Check the actions above and confirm they succeeded.',
      proof_anchor_count: 0,
      side_effect_count: sideEffectCount,
    }
  }
  if (proofAnchorCount > 0) {
    return {
      terminal: 'COMPLETE_WITH_PROOF',
      proof_anchor_count: proofAnchorCount,
      side_effect_count: sideEffectCount,
    }
  }
  return {
    terminal: 'COMPLETE_WITH_PROOF',
    verification_instructions: undefined,
    proof_anchor_count: proofAnchorCount,
    side_effect_count: sideEffectCount,
  }
}
