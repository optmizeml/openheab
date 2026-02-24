/**
 * Adapter: SelectedAction + IntentReceipt → intent directive for planner.
 * Planner must only receive this structured directive, never raw user message.
 */

import type { SelectedAction } from './action-selector'

export interface IntentReceiptForPlan {
  parsedGoal?: string
  domain?: string
}

export interface PlanDirective {
  /** Intent text to pass to generateExecutionPlan (never raw user message) */
  intentForPlanner: string
  /** Hint for planner: research | content | browser | workflow | capability */
  actionKind: SelectedAction['kind']
}

/**
 * Build a plan directive from selected action and intent receipt.
 * Returns null for clarify (caller should emit NEEDS_USER_INPUT and skip planning).
 */
export function buildPlanFromAction(
  selectedAction: SelectedAction,
  intentReceipt: IntentReceiptForPlan
): PlanDirective | null {
  const goal = (intentReceipt?.parsedGoal || '').trim() || 'User request'

  if (selectedAction.kind === 'clarify') {
    return null
  }

  switch (selectedAction.kind) {
    case 'research':
      return {
        actionKind: 'research',
        intentForPlanner: `[RESEARCH ${selectedAction.depth.toUpperCase()}] ${goal}. Produce findings and summarize; no side effects.`,
      }
    case 'recommend_options':
      return {
        actionKind: 'recommend_options',
        intentForPlanner: `[RECOMMEND OPTIONS] ${goal}. Research and compare options; present recommendations with pros/cons.`,
      }
    case 'create_content':
      return {
        actionKind: 'create_content',
        intentForPlanner: `[CREATE CONTENT] ${goal}. Draft or generate content only; no sending or posting unless user approves.`,
      }
    case 'automate_browser':
      return {
        actionKind: 'automate_browser',
        intentForPlanner: `[BROWSER AUTOMATION ${selectedAction.autonomy.toUpperCase()}] ${goal}. Use browser operator; require proof (screenshot/URL).`,
      }
    case 'workflow':
      return {
        actionKind: 'workflow',
        intentForPlanner: `[WORKFLOW] ${goal}. Multi-step recurring or triggered workflow; define steps and triggers.`,
      }
    case 'execute_known_capability':
      return {
        actionKind: 'execute_known_capability',
        intentForPlanner: `[CAPABILITY ${selectedAction.capabilityId}] ${goal}. Execute only capability ${selectedAction.capabilityId}.`,
      }
    default: {
      const a = selectedAction as SelectedAction
      return {
        actionKind: a.kind,
        intentForPlanner: `[ACTION] ${goal}`,
      }
    }
  }
}
