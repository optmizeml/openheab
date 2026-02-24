/**
 * Fast Plan Preview — First Concrete Output contract.
 * Produces 2–5 bullet steps from action + intent. Deterministic, no execution.
 * Used to show something by T+1500ms; full planner may run later.
 */

import type { SelectedAction } from '@/lib/executeos/action-selector'

export interface FastPlanPreview {
  steps: string[]
  source: 'action_intent'
}

/** Build 2–5 bullet steps from message + selected action. Safe, no side effects. */
export function buildFastPlanPreview(
  message: string,
  selectedAction: SelectedAction | null | undefined,
  mode: string
): FastPlanPreview {
  const steps: string[] = []
  const intent = (message || '').trim().slice(0, 200)

  if (mode === 'THINK') {
    steps.push('Understand your request')
    steps.push('Draft the content')
    steps.push('Present the result')
    return { steps, source: 'action_intent' }
  }

  if (mode === 'PREPARE') {
    steps.push('Understand your request')
    steps.push('Create a step-by-step plan')
    steps.push('Present the plan for your approval')
    return { steps, source: 'action_intent' }
  }

  if (selectedAction && typeof selectedAction === 'object' && 'kind' in selectedAction) {
    const kind = (selectedAction as { kind: string }).kind
    switch (kind) {
      case 'create_content':
        steps.push('Understand what you want written')
        steps.push('Draft the content')
        if (intent.toLowerCase().includes('email')) steps.push('Prepare the email or draft')
        steps.push('Show you the result')
        break
      case 'research':
        steps.push('Find relevant sources')
        steps.push('Summarize the information')
        steps.push('Present the findings')
        break
      case 'automate_browser':
        steps.push('Open the right page')
        steps.push('Complete the steps')
        steps.push('Confirm the result')
        break
      case 'recommend_options':
        steps.push('Understand your options')
        steps.push('Compare and recommend')
        steps.push('Present the best choices')
        break
      case 'workflow':
        steps.push('Define the workflow')
        steps.push('Set up the steps')
        steps.push('Confirm the schedule')
        break
      case 'clarify':
        steps.push('Ask a short clarifying question')
        steps.push('Wait for your choice')
        break
      default:
        steps.push('Understand your request')
        steps.push('Plan the steps')
        steps.push('Execute or present the plan')
    }
  } else {
    steps.push('Understand your request')
    steps.push('Plan the steps')
    steps.push('Execute or present the result')
  }

  const out = steps.slice(0, 5)
  return { steps: out.length >= 2 ? out : ['Understand your request', 'Get it done'], source: 'action_intent' }
}
