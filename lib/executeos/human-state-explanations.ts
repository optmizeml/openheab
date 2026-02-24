/**
 * Pause explanation standardization: WHY → WHAT TO DO → CTA.
 * All NEEDS_YOU states use this helper; os-panel must not show raw system messages.
 */

export type NeedsYouReason =
  | 'pair_browser'
  | 'CAPTCHA'
  | '2FA'
  | 'confirm_payment'
  | 'human_takeover'
  | 'introspection_pending'
  | 'approval'
  | string

export interface HumanExplanation {
  why: string
  whatToDo: string
  cta: string
}

const EXPLANATIONS: Record<string, HumanExplanation> = {
  pair_browser: {
    why: 'Your browser isn\'t connected yet.',
    whatToDo: 'Open Settings → Browser and pair it.',
    cta: 'Open Settings → Browser',
  },
  CAPTCHA: {
    why: 'The website asked you to verify you\'re human.',
    whatToDo: 'Complete the check in the opened page.',
    cta: 'Continue',
  },
  '2FA': {
    why: 'The site requested a two-factor code.',
    whatToDo: 'Enter the code from your app or email, then continue.',
    cta: 'Continue',
  },
  confirm_payment: {
    why: 'A payment or confirmation step is required.',
    whatToDo: 'Complete the step in the checkout or payment page.',
    cta: 'Continue',
  },
  human_takeover: {
    why: 'This step needs you to do something in the browser.',
    whatToDo: 'Complete the action in the tab shown, then continue.',
    cta: 'Continue',
  },
  introspection_pending: {
    why: 'I\'m waiting for the page to load so I can read it.',
    whatToDo: 'Open the tab and I\'ll continue automatically.',
    cta: 'Continue',
  },
  approval: {
    why: 'This action changes real data.',
    whatToDo: 'Review and approve to continue.',
    cta: 'Approve',
  },
  authentication: {
    why: 'I need access to complete this step.',
    whatToDo: 'Connect the service to continue; then I’ll resume automatically.',
    cta: 'Connect',
  },
  CONFIRMATION: {
    why: "You've hit your limit. Upgrade to continue.",
    whatToDo: 'Upgrade for more executions and credits, or dismiss to return.',
    cta: 'Upgrade',
  },
  BILLING_UNAVAILABLE: {
    why: 'Billing temporarily unavailable. Try again shortly.',
    whatToDo: 'Click Retry to try again, or dismiss.',
    cta: 'Retry',
  },
}

const DEFAULT_EXPLANATION: HumanExplanation = {
  why: 'Your input is needed to continue.',
  whatToDo: 'Complete the step in your browser or app, then continue.',
  cta: 'Continue',
}

/**
 * Returns a human-readable explanation for a NEEDS_YOU reason.
 * Os-panel and any NEEDS_YOU UI must use this only (no raw system messages).
 */
export function getHumanExplanation(reason: NeedsYouReason): HumanExplanation {
  const key = String(reason || '').trim()
  return EXPLANATIONS[key] ?? DEFAULT_EXPLANATION
}
