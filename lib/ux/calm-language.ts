/**
 * CALM INFRASTRUCTURE LANGUAGE
 *
 * ExecutionOS must feel like DNS or Git — verification document, not control panel.
 * No AI terms, automation terms, productivity terms.
 *
 * Use these for all user-facing copy.
 */

/** Map product/AI terms to calm, neutral infrastructure language */
export const CALM_TERMS: Record<string, string> = {
  automated: 'completed',
  'AI decided': 'system confirmed',
  workflow: 'process',
  agent: 'operator',
  task: 'outcome',
  dashboard: 'status',
  'run workflow': 'run process',
  'workflow run': 'run',
  'task completed': 'outcome completed',
  'task failed': 'outcome failed',
  'agent plan': 'proposed plan',
  'AI plan': 'proposed plan',
  automation: 'execution',
  'automated step': 'completed step',
  'golden task': 'first outcome',
  'first task': 'first outcome',
}

/**
 * Apply calm terminology to a string (user-facing only).
 * Use for labels, headings, and messages — not for internal keys or APIs.
 */
export function calmText(text: string): string {
  if (!text || typeof text !== 'string') return text
  let out = text
  for (const [from, to] of Object.entries(CALM_TERMS)) {
    out = out.replace(new RegExp(escapeRegex(from), 'gi'), to)
  }
  return out
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Standard statements for Calm Infrastructure Design.
 * Plain language: what happened, what to do, who is responsible.
 */
export const CALM_STATEMENTS = {
  ready: 'System is ready to execute safe steps.',
  completed: 'Completed.',
  systemConfirmed: 'System confirmed.',
  proposedPlanRejected: 'Proposed plan rejected — using safe plan.',
  manualLoginRequired: 'Sign in required. Complete sign-in in the tab, then continue.',
  pageContextChanged: 'Page context changed. Return to the original tab, then continue.',
  executionPaused: 'Execution paused.',
  rateLimitReached: 'Rate limit reached. Check execution budgets in settings.',
  noScopesEnabled: 'No execution scopes enabled. Enable scopes in execution settings.',
  reconnectRequired: 'Reconnect to continue.',
  systemsAgree: 'The systems now agree on what happened.',
  chooseSubject: 'Choose a subject to begin.',
  runSafeSteps: 'Run safe steps',
  runNext: 'Run next',
  activity: 'Activity',
  noActivityYet: 'No activity yet.',
  similarToPreviousProcess: 'Similar to previous process.',
  status: 'Status',
  whatHappened: 'What happened',
  whatToDo: 'What to do',
  whoResponsible: 'Who is responsible',
  // MDCE — Multi-Step Delegated Completion
  progressContinued: 'Progress continued automatically.',
  waitingExternalConfirmation: 'Waiting for external confirmation.',
  processCompleted: 'Process completed.',
  // CODC — Cross-Organization Delegated Coordination
  waitingOtherSystemConfirmation: 'Waiting for confirmation from another system.',
  bothSystemsConfirmed: 'Both systems confirmed the same outcome.',
  systemsSynchronized: 'Systems synchronized.',
  // AOR — Autonomous Operational Roles
  observingByDesign: 'This system normally records this outcome while another system performs the change.',
  waitingForPreferredExecutor: 'Waiting for the system that usually performs this step.',
  // v3.1 — Operator resolved drift (AHA banner)
  operatorResolvedDrift: 'Systems disagreed. Operator resolved it.',
  // v3.2 — Approval inbox
  approvalRequired: 'Approval required.',
  signInRequired: 'Sign in required.',
  accessRequiredToContinue: 'Access required to continue.',
  operatorHandlesAutomatically: 'Operator now handles this automatically.',
  confidenceImproved: 'Confidence improved.',
} as const
