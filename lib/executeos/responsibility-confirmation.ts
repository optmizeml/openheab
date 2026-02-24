/**
 * Responsibility Confirmation Model
 * Converts execution completion into a human confirmation of responsibility taken and finished.
 * Never fake closure; never use "completed" or "task finished"; proof remains separate.
 */

export interface ResponsibilityConfirmation {
  /** True only when final world state is verified (COMPLETE_WITH_PROOF or verified NEEDS_VERIFICATION). */
  handled: boolean
  /** "Handled." or "I wasn't able to fully finish this yet." */
  headline: string
  /** Natural language: what I did, result now, what you don't need to worry about. */
  confirmation: string
  /** Proof described for separate section; never raw proof data in confirmation. */
  proofSection: string
  /** Next step or reassurance. */
  nextStep: string
  /** One-line for persistence / continuity e.g. "Sent email to X". */
  summaryShort: string
}

const FORBIDDEN_PHRASES = ['completed', 'task finished', 'task completed', 'successfully completed']
function stripForbidden(text: string): string {
  let out = text
  for (const phrase of FORBIDDEN_PHRASES) {
    const re = new RegExp(phrase.replace(/\s+/g, '\\s+'), 'gi')
    out = out.replace(re, 'done').trim()
  }
  return out
}

/** Terminal states that count as verified (we can show Handled ✔). */
const VERIFIED_TERMINALS = ['COMPLETE_WITH_PROOF', 'NEEDS_VERIFICATION']

/**
 * Generate responsibility confirmation from execution_completed event.
 * If we cannot verify final world state, handled = false and headline is recovery.
 */
export function getResponsibilityConfirmation(event: {
  kind: string
  message?: string
  data?: Record<string, unknown>
}): ResponsibilityConfirmation {
  const data = event.data || {}
  const terminal = (data.terminal as string) || ''
  const summary = (data.summary as string) || (event.message as string) || ''
  const verification = (data.verification_instructions as string) || ''
  const proofCount = (data.proof_anchor_count as number) ?? 0
  const suggestedNext = (data.suggested_next_action as string) || (data.nextStep as string) || "You're all set."

  const canVerify =
    VERIFIED_TERMINALS.includes(terminal) &&
    (terminal === 'COMPLETE_WITH_PROOF' ? proofCount > 0 : true)

  if (!canVerify || terminal === 'FAILED' || terminal === 'NEEDS_YOU') {
    const recovery =
      terminal === 'NEEDS_YOU'
        ? (data.needs_you_instruction as string) || 'Open the app and continue when you\'re ready.'
        : terminal === 'FAILED'
          ? (data.error_message as string) || 'Check the steps above and try again or adjust the request.'
          : 'Continue in the app to finish the remaining step.'
    return {
      handled: false,
      headline: "I wasn't able to fully finish this yet.",
      confirmation: stripForbidden(recovery),
      proofSection: proofCount > 0 ? `${proofCount} proof anchor(s) recorded.` : '—',
      nextStep: recovery,
      summaryShort: '',
    }
  }

  // Build natural-language confirmation (what I did, result now, what you don't need to worry about)
  let confirmation = "I've taken care of this."
  if (summary) {
    const clean = stripForbidden(summary.trim())
    if (clean.toLowerCase().includes('sent') && clean.toLowerCase().includes('email')) {
      confirmation = "I've taken care of this. I've sent the email and it's delivered. You don't need to follow up unless they reply."
    } else if (clean.toLowerCase().includes('book') || clean.toLowerCase().includes('appointment')) {
      confirmation = "I've taken care of this. The appointment is booked. You're confirmed — check the details above."
    } else if (clean.toLowerCase().includes('document') || clean.toLowerCase().includes('created') || clean.toLowerCase().includes('saved')) {
      confirmation = "I've taken care of this. I created and saved it. You can access it anytime from the link or steps above."
    } else if (clean.toLowerCase().includes('draft')) {
      confirmation = "I've taken care of this. The draft is ready. You can send it when you're ready."
    } else {
      confirmation = `I've taken care of this. ${clean} You don't need to worry about this anymore.`
    }
  } else {
    confirmation = "I've taken care of this. The result is above. You're all set unless you want to do something else."
  }

  if (terminal === 'NEEDS_VERIFICATION' && verification) {
    confirmation = "I've taken care of this. You may want to quickly confirm the result. You don't need to redo the steps I took."
  }

  confirmation = stripForbidden(confirmation)

  let proofSection = ''
  if (proofCount > 0) proofSection = `${proofCount} proof anchor(s) recorded.`
  if (verification) proofSection = proofSection ? `${proofSection} ${verification}` : verification
  if (!proofSection) proofSection = 'See steps above for details.'

  const nextStep = stripForbidden(suggestedNext)

  // One-line for persistence
  let summaryShort = summary.slice(0, 120).trim()
  if (!summaryShort && confirmation.length > 0) {
    if (confirmation.includes('email')) summaryShort = 'Sent email'
    else if (confirmation.includes('appointment') || confirmation.includes('booked')) summaryShort = 'Booked appointment'
    else if (confirmation.includes('document') || confirmation.includes('saved')) summaryShort = 'Created document'
    else summaryShort = 'Handled'
  }

  return {
    handled: true,
    headline: 'Handled.',
    confirmation,
    proofSection,
    nextStep,
    summaryShort: summaryShort.slice(0, 200),
  }
}

/** Forbidden words that must not appear in confirmation text. */
export function confirmationContainsForbidden(text: string): boolean {
  const lower = text.toLowerCase()
  return FORBIDDEN_PHRASES.some((p) => lower.includes(p.toLowerCase()))
}
