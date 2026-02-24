/**
 * Premium action summary: title + bullets + optional "Needs you" line.
 * Matches actual behavior; no vague "I can help" copy.
 */

import type { SelectedAction } from './action-selector'

export interface ActionSummaryResult {
  title: string
  bullets: string[]
  requiresYou?: string
}

export function getActionSummary(action: SelectedAction): ActionSummaryResult {
  switch (action.kind) {
    case 'research':
      return {
        title: "I'll find the best options and summarize them.",
        bullets: [
          'Search and gather relevant sources.',
          'Compare and summarize findings.',
          'Suggest next steps you can take.',
        ],
      }
    case 'recommend_options':
      return {
        title: "I'll research options and recommend the best fit.",
        bullets: [
          'Find and compare options.',
          'Summarize pros and cons.',
          'Recommend one with a short reason.',
        ],
      }
    case 'create_content':
      return {
        title: "I'll draft this and iterate until you like it.",
        bullets: [
          'Generate a first draft.',
          'You can ask for edits or a new version.',
          'No sending or posting until you approve.',
        ],
      }
    case 'automate_browser':
      if (action.autonomy === 'assisted') {
        return {
          title: "I'll guide you step-by-step and pause for approvals.",
          bullets: [
            'Walk through each step in the browser.',
            'Pause before sensitive actions (login, payment, submit).',
            'You approve or complete each step.',
          ],
          requiresYou: 'Approve each step before I continue.',
        }
      }
      return {
        title: "I'll do this in your browser and show proof.",
        bullets: [
          'Run the task in the browser.',
          'Capture proof (screenshot or URL) when done.',
          'Pause only if login, CAPTCHA, or 2FA is needed.',
        ],
        requiresYou: 'If login or CAPTCHA appears, I’ll pause and tell you what to do.',
      }
    case 'workflow':
      return {
        title: "I'll set up a recurring workflow.",
        bullets: [
          'Define steps and triggers.',
          'Run on schedule or when conditions are met.',
          'You can pause or edit the workflow anytime.',
        ],
      }
    case 'execute_known_capability':
      return {
        title: `I'll run: ${action.capabilityId}.`,
        bullets: ['Execute the capability and report the result.'],
      }
    case 'clarify':
      return {
        title: action.question || "I need a quick clarification.",
        bullets: [],
      }
    default:
      return {
        title: "I'll handle that.",
        bullets: ['Proceeding with your request.'],
      }
  }
}

/**
 * One-line summary string (backward compatible with existing getActionSummary string usage).
 */
export function getActionSummaryLine(action: SelectedAction): string {
  const s = getActionSummary(action)
  if (s.bullets.length === 0) return s.title
  return `${s.title} ${s.bullets[0]}`
}
