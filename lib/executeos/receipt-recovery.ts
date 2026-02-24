/**
 * Receipt + Recovery: premium failure handling.
 * When something fails, show recovery steps and a clear CTA instead of raw errors.
 * Uses recovery-builder for ERROR state so every failure has a recovery plan.
 */

import type { StepContract } from './step-contracts'
import { buildRecoveryPlan } from './recovery-builder'

export interface RunLike {
  runId?: string | null
  goalId?: string | null
  terminal?: string
  proofAnchorCount?: number
}

export interface EventLike {
  kind: string
  data?: Record<string, unknown>
  message?: string
}

export interface ReceiptAndRecovery {
  receiptSummary: string
  proofAnchors: Array<{ type: string; description: string }>
  recoverySteps: string[]
  suggestedNextAction: { label: string; action: 'retry' | 'continue' | 'export_trace' | 'share' }
}

/**
 * Build receipt summary and recovery steps from run, last event, and optional step contract.
 * For ERROR state, uses recovery-builder so every failure has a clear recovery plan.
 */
export function buildReceiptAndRecovery(
  run: RunLike,
  lastEvent: EventLike | undefined,
  contract: StepContract | undefined
): ReceiptAndRecovery {
  const proofAnchors =
    contract?.requiredProof?.map((p) => ({ type: p.type, description: p.description })) ?? []

  const isError = lastEvent?.kind === 'error'
  const plan = isError ? buildRecoveryPlan(contract, lastEvent as any) : null

  const recoverySteps: string[] = plan
    ? plan.recoverySteps
    : (() => {
        const steps: string[] = []
        if (contract?.failureRecovery) steps.push(contract.failureRecovery)
        if (lastEvent?.data?.message && typeof lastEvent.data.message === 'string') {
          const msg = lastEvent.data.message as string
          if (!steps.some((s) => s.includes(msg)) && !msg.toLowerCase().includes('timeout') && !msg.toLowerCase().includes('error')) {
            steps.push(msg)
          }
        }
        if (steps.length === 0) steps.push('Check the step and try again, or complete it manually and click Continue.')
        if (steps.length > 3) steps.splice(3)
        return steps
      })()

  const receiptSummary = plan
    ? plan.explanation
    : run.terminal === 'COMPLETE_WITH_PROOF' || run.terminal === 'NEEDS_VERIFICATION'
      ? `Done. ${run.proofAnchorCount ?? 0} proof anchor(s).`
      : run.terminal === 'NEEDS_YOU'
        ? 'Paused — action required to continue.'
        : lastEvent?.kind === 'error'
          ? 'Execution hit an issue. Use the steps below to recover.'
          : 'Run stopped. Use the steps below to recover.'

  const suggestedNextAction = plan
    ? { label: plan.primaryAction.label, action: (plan.primaryAction.action === 'connect' ? 'retry' : plan.primaryAction.action) as 'retry' | 'continue' | 'export_trace' | 'share' }
    : run.terminal === 'NEEDS_YOU'
      ? { label: 'Continue', action: 'continue' as const }
      : lastEvent?.kind === 'error'
        ? { label: 'Retry', action: 'retry' as const }
        : (run.proofAnchorCount ?? 0) > 0
          ? { label: 'Share', action: 'share' as const }
          : { label: 'Export trace', action: 'export_trace' as const }

  return {
    receiptSummary,
    proofAnchors,
    recoverySteps,
    suggestedNextAction,
  }
}
