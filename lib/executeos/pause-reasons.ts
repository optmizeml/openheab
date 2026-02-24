/**
 * No silent pause: every pause must emit reason, message, and nextStep.
 * Fallback when missing so UI never shows "nothing happened".
 */

export const PAUSE_REASONS = [
  'clarify',
  'pair_browser',
  'captcha',
  'two_factor',
  'confirm_payment',
  'human_takeover',
  'missing_context',
  'plan_mismatch',
  'approval_required',
  'stream_offline',
  'authentication', // connector missing/expired; use data.connectorId, suggestedNextAction for CTA
] as const

export type PauseReason = (typeof PAUSE_REASONS)[number]

export interface PausePayload {
  reason: PauseReason | string
  message: string
  nextStep: string
  [k: string]: unknown
}

const FALLBACK: PausePayload = {
  reason: 'missing_context',
  message: "I need one quick detail before I can continue.",
  nextStep: "Tell me what you'd like me to do next.",
}

/**
 * Normalize pause data so execution_paused and user_input_requested always have reason, message, nextStep.
 */
export function normalizePausePayload(data: Record<string, unknown> | null | undefined): PausePayload {
  if (!data || typeof data !== 'object') return FALLBACK
  const reason = (data.reason as string) || FALLBACK.reason
  const message = typeof data.message === 'string' && data.message.trim() ? data.message : FALLBACK.message
  const nextStep = typeof data.nextStep === 'string' && data.nextStep.trim() ? data.nextStep : FALLBACK.nextStep
  return { ...data, reason, message, nextStep } as PausePayload
}

/**
 * Build data for user_input_requested with guaranteed reason, message, nextStep.
 */
export function buildUserInputRequestedData(
  options: Partial<{ reason: PauseReason | string; message: string; nextStep: string; instructions: string[] }> & Record<string, unknown>
): Record<string, unknown> {
  const payload = normalizePausePayload({
    reason: options.reason ?? 'missing_context',
    message: options.message ?? FALLBACK.message,
    nextStep: options.nextStep ?? FALLBACK.nextStep,
    ...options,
  })
  if (options.instructions != null) payload.instructions = options.instructions
  return payload
}
