/**
 * Execution Feedback Model — Layer 2 & 3
 * Maps execution events to human-readable progress and standard completion block.
 * No new states; only message clarity and consistency.
 */

export type ProgressCategory = 'research' | 'browser' | 'content' | 'send' | 'plan' | 'general'

/** Map event kind + data to friendly progress (update at least every 2s; never repeat identical > 6s). */
export function getProgressMessageForEvent(event: {
  kind: string
  message?: string
  data?: Record<string, unknown>
}): string {
  const msg = (event.message || '').trim()
  const data = event.data || {}
  const stepTitle = (data.title as string) || (data.stepTitle as string) || ''
  const stepDesc = (data.description as string) || (data.stepDescription as string) || ''
  const action = data.action as { type?: string } | undefined
  const actionType = action?.type || (data.actionType as string) || ''

  switch (event.kind) {
    case 'plan_step_started':
      return stepTitle || stepDesc || msg || 'Working on this step.'
    case 'execution_preview':
      return msg || (data.summary as string) || 'About to execute.'
    case 'plan_generated':
      return 'Plan ready.'
    case 'info':
      if (data.browser_started) return 'Opening page.'
      if (data.browser_completed) return 'Finished with that page.'
      if (data.status === 'STILL_WORKING') return 'Still working — this part takes a moment.'
      if (msg === 'Starting...') return 'Starting.'
      return msg || 'Working…'
    case 'plan_step_completed':
      return msg ? `✓ ${msg}` : 'Step done.'
    case 'result':
      return msg || 'Step done.'
    default:
      if (actionType?.includes('research') || actionType?.includes('search')) return 'Looking for sources.'
      if (actionType?.includes('browser') || actionType?.includes('open')) return 'Opening page.'
      if (actionType?.includes('content') || actionType?.includes('draft')) return 'Drafting.'
      if (actionType?.includes('email.send') || actionType?.includes('send')) return 'Preparing to send.'
      if (msg) return msg
      return 'Working…'
  }
}

/** Standard completion block: Done ✔ / What happened / Proof / Next step. */
export interface CompletionBlock {
  done: boolean
  whatHappened: string
  proof: string
  nextStep: string
}

export function getCompletionBlock(event: {
  kind: string
  message?: string
  data?: Record<string, unknown>
}): CompletionBlock {
  const data = event.data || {}
  const terminal = data.terminal as string | undefined
  const proofAnchors = (data.proof_anchors as unknown[]) || (data.proofAnchor as unknown[]) || []
  const proofCount = (data.proof_anchor_count as number) ?? proofAnchors.length
  const verification = (data.verification_instructions as string) || ''
  const summary = (data.summary as string) || event.message || ''

  let whatHappened = summary
  if (!whatHappened && terminal === 'COMPLETE_WITH_PROOF') whatHappened = 'Completed with proof.'
  if (!whatHappened && terminal === 'NEEDS_VERIFICATION') whatHappened = verification || 'Check the actions above.'
  if (!whatHappened) whatHappened = 'Task completed.'

  let proof = ''
  if (proofCount > 0) proof = `${proofCount} proof anchor(s) recorded.`
  if (verification) proof = proof ? `${proof} ${verification}` : verification
  if (!proof) proof = 'See steps above for details.'

  const nextStep = (data.suggested_next_action as string) || (data.nextStep as string) || "You're all set."

  return {
    done: true,
    whatHappened,
    proof,
    nextStep,
  }
}

/** Stall hint when no event for 3s. */
export const STALL_HINT_AFTER_MS = 3000
/** Explain what we're waiting on when no event for 8s. */
export const STALL_EXPLAIN_AFTER_MS = 8000

export function getStallHint(quietMs: number, currentStepLabel?: string): string {
  if (quietMs >= STALL_EXPLAIN_AFTER_MS) {
    return currentStepLabel
      ? `Still working — waiting on: ${currentStepLabel}`
      : 'Still working — waiting on the next step.'
  }
  if (quietMs >= STALL_HINT_AFTER_MS) {
    return 'Still working — this part takes a moment.'
  }
  return ''
}
