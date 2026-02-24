/**
 * Default behavior guardrails for the decision layer.
 * Ensures planner/execution always output something user-visible; no silent pauses.
 */

import type { SelectedAction } from './action-selector'

export interface GuardrailResult {
  /** Show this message to user (never blank) */
  userMessage: string
  /** Require approval before proceeding */
  requireApproval?: boolean
  /** Suggest alternative action */
  suggestAlternative?: string
  /** Block execution (e.g. impossible) */
  blockExecution?: boolean
}

/**
 * Apply default behaviors: if no plan, long op, irreversible, impossible, or vague.
 * Planner/UI should use this so the user always sees a clear state.
 */
export function applyDefaultBehaviors(
  selectedAction: SelectedAction,
  options: {
    hasPlan?: boolean
    isLongOperation?: boolean
    isIrreversible?: boolean
    isImpossible?: boolean
    isVague?: boolean
  } = {}
): GuardrailResult | null {
  const { hasPlan = true, isLongOperation = false, isIrreversible = false, isImpossible = false, isVague = false } = options

  if (!hasPlan) {
    return {
      userMessage: 'I need a bit more detail to plan this. What would you like me to do first?',
      blockExecution: true,
    }
  }

  if (isImpossible) {
    return {
      userMessage: "I can't do that exactly. I can suggest something similar—would you like a few options?",
      suggestAlternative: 'recommend_options',
      blockExecution: true,
    }
  }

  if (isVague) {
    return {
      userMessage: "I want to help. Could you pick one: find something, create a draft, or do a task in an app?",
      suggestAlternative: 'recommend_options',
      blockExecution: false,
    }
  }

  if (isLongOperation) {
    return {
      userMessage: "This may take a few minutes. I'll show you progress as I go.",
      requireApproval: false,
    }
  }

  if (isIrreversible) {
    return {
      userMessage: "This action can't be undone. Approve to continue.",
      requireApproval: true,
    }
  }

  return null
}

/**
 * Get a short "Here's what I'll do" summary for the selected action.
 * Never return empty; used so UI never shows blank state.
 */
export function getActionSummary(selectedAction: SelectedAction): string {
  switch (selectedAction.kind) {
    case 'research':
      return selectedAction.depth === 'deep' ? "I'll do a thorough search and summarize." : "I'll look that up and summarize."
    case 'recommend_options':
      return "I'll find options and recommend the best fit."
    case 'create_content':
      return "I'll draft that for you."
    case 'automate_browser':
      return selectedAction.autonomy === 'assisted'
        ? "I'll guide you through the steps in the browser."
        : "I'll do that in the browser and show you proof."
    case 'workflow':
      return "I'll set up a recurring workflow."
    case 'execute_known_capability':
      return `I'll run: ${selectedAction.capabilityId}.`
    case 'clarify':
      return selectedAction.question || "I need a quick clarification."
    default:
      return "I'll handle that."
  }
}
