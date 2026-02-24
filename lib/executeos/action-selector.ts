/**
 * Action Selector — decision layer between Intent and Plan.
 * Converts vague human requests into a concrete operational intention.
 * Never returns undefined; never pauses the system; prefers helpful action over safe inaction.
 */

export type SelectedAction =
  | { kind: 'research'; depth: 'quick' | 'deep' }
  | { kind: 'recommend_options' }
  | { kind: 'create_content' }
  | { kind: 'automate_browser'; autonomy: 'full' | 'assisted' }
  | { kind: 'workflow' }
  | { kind: 'execute_known_capability'; capabilityId: string }
  | { kind: 'clarify'; question: string }

export interface IntentReceiptForSelector {
  parsedGoal?: string
  domain?: string
  mode?: string
  confidence?: { score?: number; reasons?: string[] }
  needsClarification?: boolean
}

export interface ActionSelectorContext {
  userId?: string
  hasActiveRun?: boolean
  /** Known capability IDs from registry (e.g. email.send, calendar.create) */
  knownCapabilityIds?: string[]
}

const RESEARCH_TRIGGERS = /\b(find|look up|search|what is|ideas|options|research|look for|get info)\b/i
const BROWSER_TRIGGERS = /\b(apply|book|order|buy|sign up|fill|submit|post|upload|checkout|pay|cancel|refund|schedule|navigate|open (the )?website|log in|register)\b/i
const CONTENT_TRIGGERS = /\b(write|draft|generate|create text|make a plan|compose|summarize|outline|email|message)\b/i
const WORKFLOW_TRIGGERS = /\b(every|daily|automatically|monitor|track|recurring|whenever|each (day|week)|remind me)\b/i
const RECOMMEND_TRIGGERS = /\b(best|which should|compare|recommend|suggest|what('s| is) (the )?best|options for|choose between)\b/i

/** Login/payment/irreversible/application hints → prefer assisted */
const ASSISTED_TRIGGERS = /\b(login|log in|pay|payment|purchase|buy|checkout|transfer|delete|remove (all|everything)|irreversible|apply|sign up|register)\b/i

/**
 * Select a concrete action from intent. Never returns undefined; never pauses.
 * If uncertain → return clarify with a short helpful question.
 */
export async function selectActionFromIntent(
  intentReceipt: IntentReceiptForSelector,
  messageText: string,
  context: ActionSelectorContext = {}
): Promise<SelectedAction> {
  const text = (messageText || intentReceipt?.parsedGoal || '').trim()
  if (!text || text.length < 2) {
    return { kind: 'clarify', question: 'What do you want finished? For example: find something, create something, or complete a task in an app.' }
  }

  const lower = text.toLowerCase()

  // Recommend options
  if (RECOMMEND_TRIGGERS.test(lower) || /what should i (do|try|use)\b/i.test(lower) || /\bwhat('s| is) (the )?best\b/i.test(lower)) {
    return { kind: 'recommend_options' }
  }

  // Workflow / recurring
  if (WORKFLOW_TRIGGERS.test(lower)) {
    return { kind: 'workflow' }
  }

  // Research
  if (RESEARCH_TRIGGERS.test(lower)) {
    const depth = /\b(deep|thorough|comprehensive|detailed|full)\b/i.test(lower) ? 'deep' : 'quick'
    return { kind: 'research', depth }
  }

  // Browser automation
  if (BROWSER_TRIGGERS.test(lower)) {
    const autonomy = ASSISTED_TRIGGERS.test(lower) ? 'assisted' : 'full'
    return { kind: 'automate_browser', autonomy }
  }

  // Content creation
  if (CONTENT_TRIGGERS.test(lower)) {
    return { kind: 'create_content' }
  }

  // Known capability: if context has capabilityIds and text matches one, use it (optional)
  const known = context.knownCapabilityIds || []
  for (const capId of known) {
    if (lower.includes(capId.toLowerCase().replace(/\./g, ' '))) {
      return { kind: 'execute_known_capability', capabilityId: capId }
    }
  }

  // Vague or ambiguous
  if (text.length < 10 || /\b(something|thing|it|that|do (it|that))\b/i.test(lower)) {
    return { kind: 'clarify', question: 'What do you want finished? For example: find something, write a draft, fill a form, or recommend options.' }
  }

  // Default: treat as content or research depending on domain
  const domain = (intentReceipt?.domain || '').toLowerCase()
  if (domain === 'research' || domain === 'content') {
    return domain === 'research' ? { kind: 'research', depth: 'quick' } : { kind: 'create_content' }
  }

  // Prefer helpful action: assume create_content for short requests, research for questions
  if (/\?$/.test(text) || /^(how|what|why|when|where|who)\b/i.test(lower)) {
    return { kind: 'research', depth: 'quick' }
  }
  return { kind: 'create_content' }
}
