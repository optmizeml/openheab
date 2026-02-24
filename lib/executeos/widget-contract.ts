/**
 * Widget contract (Step 2): every widget declares context requirements and behavior.
 */

export type WidgetKind = 'CONTENT' | 'EXECUTION'

export interface WidgetContract {
  widgetId: string
  label: string
  description: string
  requiredContext: {
    thread?: boolean
    goal?: boolean
    run?: boolean
  }
  /** Exact prompt submitted or action called (e.g. "POST /api/execution/resume") */
  action: string
  kind: WidgetKind
  permissions?: string[]
}

/** Check if current context satisfies the widget's required context */
export function hasRequiredContext(
  contract: WidgetContract,
  context: { threadId?: string | null; goalId?: string | null; runId?: string | null }
): boolean {
  if (contract.requiredContext.thread && !context.threadId) return false
  if (contract.requiredContext.goal && !context.goalId) return false
  if (contract.requiredContext.run && !context.runId) return false
  return true
}

export function getDisabledReason(
  contract: WidgetContract,
  context: { threadId?: string | null; goalId?: string | null; runId?: string | null }
): string | null {
  if (hasRequiredContext(contract, context)) return null
  const missing: string[] = []
  if (contract.requiredContext.thread && !context.threadId) missing.push('thread')
  if (contract.requiredContext.goal && !context.goalId) missing.push('goal')
  if (contract.requiredContext.run && !context.runId) missing.push('run')
  return `Missing context: ${missing.join(', ')}`
}

/** Known widget contracts for UI enforcement */
export const WIDGET_CONTRACTS: Record<string, WidgetContract> = {
  continue_resume: {
    widgetId: 'continue_resume',
    label: 'Continue',
    description: 'Resume this run after you complete the required step (e.g. CAPTCHA, 2FA).',
    requiredContext: { thread: false, goal: true, run: true },
    action: 'POST /api/execution/resume',
    kind: 'EXECUTION',
    permissions: ['execution:resume'],
  },
  stop_all: {
    widgetId: 'stop_all',
    label: 'Stop all',
    description: 'Pause all running executions. Shows confirmation with current running count.',
    requiredContext: {},
    action: 'POST /api/goals/stop-all',
    kind: 'EXECUTION',
    permissions: ['execution:stop'],
  },
  share: {
    widgetId: 'share',
    label: 'Share',
    description: 'Open the share page for this goal to get a shareable link.',
    requiredContext: { goal: true },
    action: 'Navigate to /goals/[goalId]/share',
    kind: 'CONTENT',
  },
  proof: {
    widgetId: 'proof',
    label: 'Proof',
    description: 'View proof and trace for this run.',
    requiredContext: { goal: true },
    action: 'Navigate to /goals/[goalId]/trace or show proof overlay',
    kind: 'CONTENT',
  },
}
