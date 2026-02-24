/**
 * Every ERROR state converts to a recovery plan: explanation, recovery steps (max 3), single primary action.
 * Never show raw errors; always show a recovery plan so the agent never looks confused.
 */

import type { StepContract } from './step-contracts'

export interface RecoveryPlan {
  explanation: string
  recoverySteps: string[]
  primaryAction: { label: string; action: 'retry' | 'continue' | 'export_trace' | 'connect' | 'open_page' }
}

function normalizeMessage(msg: unknown): string {
  if (typeof msg === 'string') return msg
  if (msg && typeof msg === 'object' && 'message' in msg && typeof (msg as any).message === 'string') {
    return (msg as any).message
  }
  return ''
}

/**
 * Build a recovery plan from last step contract and last error.
 * Input: lastStepContract + lastError (event or message).
 * Output: explanation sentence, recovery steps (max 3), single primary action.
 */
export function buildRecoveryPlan(
  lastStepContract: StepContract | undefined,
  lastError: { kind?: string; data?: { message?: string; code?: string }; message?: string } | undefined
): RecoveryPlan {
  const message = normalizeMessage(lastError?.data?.message ?? lastError?.message ?? '')
  const lower = message.toLowerCase()

  // missing permission / not connected → connect account
  if (
    lower.includes('not connected') ||
    lower.includes('permission') ||
    lower.includes('oauth') ||
    lower.includes('connect') ||
    lower.includes('authorization')
  ) {
    return {
      explanation: 'This action needs a connected account.',
      recoverySteps: [
        'Open Settings or Connectors and connect the required account (e.g. Gmail, Slack).',
        'Return here and run again.',
      ],
      primaryAction: { label: 'Open Connectors', action: 'connect' },
    }
  }

  // selector failed / element not found → open page and retry
  if (
    lower.includes('selector') ||
    lower.includes('element not found') ||
    lower.includes('not found') ||
    lower.includes('timeout') && lower.includes('click')
  ) {
    return {
      explanation: 'The page or element wasn’t available in time.',
      recoverySteps: [
        'Open the page in your browser and complete the step manually if needed.',
        'Click Retry to run again, or Continue if you’ve already finished the step.',
      ],
      primaryAction: { label: 'Retry', action: 'retry' },
    }
  }

  // rate limit → wait and retry
  if (lower.includes('rate limit') || lower.includes('too many requests') || lower.includes('429')) {
    return {
      explanation: 'Too many requests; the service asked us to slow down.',
      recoverySteps: [
        'Wait a minute, then try again.',
        'If you use this action often, consider spacing out runs.',
      ],
      primaryAction: { label: 'Retry', action: 'retry' },
    }
  }

  // browser unpaired / pair_browser
  if (lower.includes('pair') || lower.includes('browser') && (lower.includes('connect') || lower.includes('not connected'))) {
    return {
      explanation: 'Your browser isn’t connected yet.',
      recoverySteps: [
        'Open Settings → Browser and pair your browser.',
        'Then run again.',
      ],
      primaryAction: { label: 'Open Settings', action: 'connect' },
    }
  }

  // Use step contract failure recovery if present
  const steps: string[] = []
  if (lastStepContract?.failureRecovery) {
    steps.push(lastStepContract.failureRecovery)
  }
  if (message && !steps.some((s) => s.includes(message))) {
    steps.push(message)
  }
  if (steps.length === 0) {
    steps.push('Check the step and try again, or complete it manually and click Continue.')
  }
  if (steps.length > 3) steps.splice(3)

  const explanation =
    lastError?.kind === 'error'
      ? 'Execution hit an issue. Use the steps below to recover.'
      : 'Something went wrong. Use the steps below to recover.'

  return {
    explanation,
    recoverySteps: steps,
    primaryAction: { label: 'Retry', action: 'retry' },
  }
}
