/**
 * Single UI state machine: one derived state and CTAs so widgets make sense.
 * All panels (NeedsYou, Clarify, Approval, etc.) are driven by this state.
 * Receipt+Recovery is built automatically from events when not provided.
 *
 * Operator Contract state mapping (only these states exist):
 * PLANNING | APPROVAL_REQUIRED | EXECUTING | WAITING_ON_USER | RECOVERING | COMPLETED | FAILED
 * Internal names: NEEDS_YOU = WAITING_ON_USER, ERROR = FAILED. RECOVERING shown during retry/recovery.
 */

import { buildReceiptAndRecovery } from './receipt-recovery'
import type { StepContract } from './step-contracts'

export type ExecutionPreference = 'assist' | 'execute'

export interface RunEventLike {
  kind: string
  data?: Record<string, unknown>
  message?: string
  ts?: string
}

export interface GoalLike {
  id: string
  status?: string
  intent_text?: string | null
  type?: string
}

export interface UiStateInput {
  events: RunEventLike[]
  goal: GoalLike | null
  preference: ExecutionPreference
  loading?: boolean
  /** From stream: approval_required + stored envelope for APPROVAL_REQUIRED */
  approvalRequired?: boolean
  intentEnvelope?: { userText: string; source: string; clientActionId: string; [k: string]: unknown } | null
  /** NEEDS_YOU: reason + instructions */
  needsYou?: { reason: string; instructions: string[]; runId: string; goalId: string; taskId?: string } | null
  /** CLARIFY_INTENT: plan_mismatch data */
  planMismatch?: {
    goalId: string
    runId: string
    alignment: { aligned: boolean; suggestion?: string; reason?: string }
    intentText: string
    options: { id: string; title?: string; label?: string; intentText: string }[]
  } | null
  /** Terminal run snapshot (COMPLETED) */
  terminalSnapshot?: {
    runId: string
    goalId: string
    terminal: string
    proofAnchorCount?: number
    verificationInstructions?: string
    receiptSummary?: string
    proofAnchors?: Array<{ type: string; description: string }>
  } | null
  streamStatus?: 'connected' | 'reconnecting' | 'offline' | ''
  runId?: string | null
  /** True when we have an active run (execution started) and no terminal yet */
  executing?: boolean
  /** Receipt + recovery (from buildReceiptAndRecovery) for ERROR/NEEDS_YOU/COMPLETED */
  receiptRecovery?: import('./receipt-recovery').ReceiptAndRecovery | null
  /** NO SILENCE GUARANTEE: Time since submit (ms) */
  timeSinceSubmit?: number
  /** NO SILENCE GUARANTEE: Time since last event (ms) */
  timeSinceLastEvent?: number
  /** HEARTBEAT: Number of consecutive missed heartbeats */
  missedHeartbeats?: number
  /** DEGRADED/RECOVERY state tracking */
  connectionState?: 'normal' | 'degraded' | 'recovery'
}

export interface CtaAction {
  action: 'APPROVE' | 'CONTINUE' | 'CLARIFY' | 'STOP' | 'RETRY_STREAM' | 'EDIT_REQUEST' | 'REPORT' | 'NONE'
  label: string
  /** For APPROVE: intentEnvelope. For CLARIFY: option. For CONTINUE: runId/goalId. */
  payload?: unknown
}

export type UiState =
  | { status: 'IDLE'; primaryCta: CtaAction; secondaryCta: CtaAction | null }
  | { status: 'PLANNING'; message: string; primaryCta: CtaAction; secondaryCta: CtaAction | null }
  | { status: 'APPROVAL_REQUIRED'; message: string; planPreview?: unknown; intentEnvelope?: unknown; primaryCta: CtaAction; secondaryCta: CtaAction | null }
  | { status: 'EXECUTING'; message: string; primaryCta: CtaAction; secondaryCta: CtaAction | null }
  | { status: 'NEEDS_YOU'; reason: string; instructions: string[]; runId: string; goalId: string; taskId?: string; primaryCta: CtaAction; secondaryCta: CtaAction | null; recoverySteps?: string[]; why?: string; waitTime?: string }
  | { status: 'CLARIFY_INTENT'; message: string; planMismatch: NonNullable<UiStateInput['planMismatch']>; primaryCta: CtaAction; secondaryCta: CtaAction | null }
  | { status: 'VERIFYING'; message: string; primaryCta: CtaAction; secondaryCta: CtaAction | null }
  | { status: 'COMPLETED'; message: string; terminalSnapshot: NonNullable<UiStateInput['terminalSnapshot']>; primaryCta: CtaAction; secondaryCta: CtaAction | null; receiptRecovery?: import('./receipt-recovery').ReceiptAndRecovery | null }
  | { status: 'ERROR'; message: string; userSafe?: boolean; primaryCta: CtaAction; secondaryCta: CtaAction | null; recoverySteps?: string[]; suggestedNextAction?: { label: string; action: string }; runId?: string; goalId?: string }
  | { status: 'OFFLINE'; message: string; primaryCta: CtaAction; secondaryCta: CtaAction | null }
  | { status: 'RECOVERING'; message: string; primaryCta: CtaAction; secondaryCta: CtaAction | null; recoveryOptions?: Array<{ label: string; action: string; payload?: unknown }> }

const noOp: CtaAction = { action: 'NONE', label: '' }

function lastEvent<K extends string>(events: RunEventLike[], kind: K): RunEventLike | undefined {
  for (let i = events.length - 1; i >= 0; i--) {
    if (events[i].kind === kind) return events[i]
  }
  return undefined
}

function hasEvent(events: RunEventLike[], kind: string): boolean {
  return events.some((e) => e.kind === kind)
}

/** Find last step_contract event (kind or data.contract) and return contract for receipt/recovery */
function lastStepContractFromEvents(events: RunEventLike[]): StepContract | undefined {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i]
    const c = e.data && (e.data as any).contract
    if (e.kind === 'step_contract' || e.kind === 'plan_step_started' || c) {
      if (c && typeof c.failureRecovery === 'string' && Array.isArray(c.requiredProof)) {
        return c as StepContract
      }
    }
  }
  return undefined
}

/** Build receiptRecovery from events when not provided (NEEDS_YOU / ERROR / COMPLETED) */
function ensureReceiptRecovery(
  input: UiStateInput,
  goalId: string | undefined,
  runIdVal: string | undefined
): import('./receipt-recovery').ReceiptAndRecovery {
  if (input.receiptRecovery) return input.receiptRecovery
  const events = input.events ?? []
  const lastErrorEv = lastEvent(events, 'error')
  const contract = lastStepContractFromEvents(events)
  const run = {
    runId: runIdVal,
    goalId,
    terminal: input.terminalSnapshot?.terminal,
    proofAnchorCount: input.terminalSnapshot?.proofAnchorCount,
  }
  if (input.needsYou) {
    run.terminal = 'NEEDS_YOU'
  }
  return buildReceiptAndRecovery(run, lastErrorEv as import('./receipt-recovery').EventLike, contract)
}

/**
 * Derive a single UI state from events, goal, and preferences.
 * One state wins; CTAs map to exactly one backend call.
 * Receipt+Recovery is attached automatically for NEEDS_YOU/ERROR/COMPLETED using last step_contract + last error.
 */
export function deriveUiState(input: UiStateInput): UiState {
  const {
    events = [],
    goal,
    preference,
    loading,
    approvalRequired,
    intentEnvelope,
    needsYou,
    planMismatch,
    terminalSnapshot,
    streamStatus,
    runId,
    executing,
  } = input

  const goalId = goal?.id ?? needsYou?.goalId ?? undefined
  const runIdVal = runId ?? lastEvent(events, 'execution_started')?.data?.runId as string | undefined ?? needsYou?.runId
  
  // RULE 1: NO SILENCE GUARANTEE - Check connection state first
  const connectionState = input.connectionState || 'normal'
  const timeSinceSubmit = input.timeSinceSubmit ?? 0
  const timeSinceLastEvent = input.timeSinceLastEvent ?? 0
  const missedHeartbeats = input.missedHeartbeats ?? 0
  const isExecuting = executing ?? (hasEvent(events, 'execution_started') && !hasEvent(events, 'execution_completed'))

  // Launch Monetization: WAITING_ON_USER for upgrade — one sentence, Upgrade / Not now
  const upgradeEv = lastEvent(events, 'upgrade_required')
  if (upgradeEv && goalId && runIdVal) {
    return {
      status: 'NEEDS_YOU',
      reason: 'CONFIRMATION',
      instructions: ["You've hit your limit. Upgrade to continue."],
      runId: runIdVal,
      goalId,
      primaryCta: { action: 'NONE', label: 'Upgrade', payload: { openPricing: true } },
      secondaryCta: { action: 'NONE', label: 'Not now', payload: { dismissUpgrade: true } },
    }
  }

  if (input.needsYou && input.needsYou.reason === 'BILLING_UNAVAILABLE') {
    return {
      status: 'NEEDS_YOU',
      reason: 'BILLING_UNAVAILABLE',
      instructions: ['Billing temporarily unavailable. Try again shortly.'],
      runId: input.needsYou.runId,
      goalId: input.needsYou.goalId,
      primaryCta: { action: 'CONTINUE', label: 'Retry', payload: { runId: input.needsYou.runId, goalId: input.needsYou.goalId } },
      secondaryCta: { action: 'NONE', label: 'Not now', payload: { dismissUpgrade: true } },
    }
  }

  if (input.needsYou && (input.needsYou.reason === 'CAPTCHA' || input.needsYou.reason === '2FA' || input.needsYou.reason === 'confirm_payment' || input.needsYou.reason === 'pair_browser' || input.needsYou.reason === 'human_takeover' || input.needsYou.reason === 'introspection_pending')) {
    const receiptRecovery = ensureReceiptRecovery(input, goalId, runIdVal)
    const isPairBrowser = input.needsYou.reason === 'pair_browser'
    return {
      status: 'NEEDS_YOU',
      reason: input.needsYou.reason,
      instructions: input.needsYou.instructions,
      runId: input.needsYou.runId,
      goalId: input.needsYou.goalId,
      taskId: input.needsYou.taskId,
      primaryCta: isPairBrowser
        ? { action: 'NONE', label: 'Open Settings → Browser', payload: { openSettingsBrowser: true } }
        : { action: 'CONTINUE', label: receiptRecovery.suggestedNextAction.label, payload: { runId: input.needsYou.runId, goalId: input.needsYou.goalId, taskId: input.needsYou.taskId } },
      secondaryCta: isPairBrowser ? null : { action: 'STOP', label: 'Stop All', payload: {} },
      recoverySteps: receiptRecovery.recoverySteps,
    }
  }

  if (planMismatch && !planMismatch.alignment.aligned) {
    return {
      status: 'CLARIFY_INTENT',
      message: planMismatch.alignment.suggestion ?? 'Plan doesn’t match your request. Pick an option.',
      planMismatch,
      primaryCta: { action: 'CLARIFY', label: 'Use option', payload: planMismatch },
      secondaryCta: { action: 'EDIT_REQUEST', label: 'Edit request', payload: {} },
    }
  }

  if (terminalSnapshot && (terminalSnapshot.terminal === 'COMPLETE_WITH_PROOF' || terminalSnapshot.terminal === 'NEEDS_VERIFICATION' || terminalSnapshot.terminal === 'COMPLETE')) {
    const receiptRecovery = ensureReceiptRecovery(input, goalId, runIdVal)
    return {
      status: 'COMPLETED',
      message: 'Done.',
      terminalSnapshot,
      primaryCta: noOp,
      secondaryCta: noOp,
      receiptRecovery,
    }
  }

  if (approvalRequired && intentEnvelope) {
    return {
      status: 'APPROVAL_REQUIRED',
      message: 'Approve to execute this plan.',
      planPreview: undefined,
      intentEnvelope,
      primaryCta: { action: 'APPROVE', label: 'Approve & Execute', payload: { intentEnvelope, goalId, runId: runIdVal } },
      secondaryCta: { action: 'EDIT_REQUEST', label: 'Edit request', payload: {} },
    }
  }

  // RULE 3: HEARTBEAT - 2 missed → RECONNECTING, 5 missed → OFFLINE
  if (missedHeartbeats >= 5 && (isExecuting || loading)) {
    return {
      status: 'OFFLINE',
      message: "We're reconnecting to the operator",
      primaryCta: { action: 'RETRY_STREAM', label: 'Retry', payload: { goalId, runId: runIdVal } },
      secondaryCta: { action: 'STOP', label: 'Cancel attempt', payload: {} },
    }
  }

  // RULE 1: RECOVERY state (>15s since submit with no events)
  if (connectionState === 'recovery' && timeSinceSubmit > 15000 && timeSinceLastEvent > 15000) {
    return {
      status: 'RECOVERING',
      message: "We're reconnecting to the operator",
      primaryCta: { action: 'RETRY_STREAM', label: 'Retry', payload: { goalId, runId: runIdVal } },
      secondaryCta: { action: 'STOP', label: 'Cancel attempt', payload: {} },
      recoveryOptions: [
        { label: 'Retry', action: 'RETRY_STREAM', payload: { goalId, runId: runIdVal } },
        { label: 'Report issue', action: 'REPORT', payload: { goalId, runId: runIdVal } },
        { label: 'Cancel attempt', action: 'STOP', payload: {} },
      ],
    }
  }

  // RULE 1: DEGRADED state (5s since submit with no events)
  if (connectionState === 'degraded' && timeSinceSubmit > 5000 && timeSinceLastEvent > 5000) {
    return {
      status: 'OFFLINE',
      message: "We're reconnecting to the operator",
      primaryCta: { action: 'RETRY_STREAM', label: 'Retry', payload: { goalId, runId: runIdVal } },
      secondaryCta: { action: 'STOP', label: 'Stop All', payload: {} },
    }
  }

  if (loading) {
    const hasExecutionStarted = events.some((e) => e.kind === 'execution_started')
    // RULE 1: Show "Handling..." immediately (within 50ms guaranteed by client)
    const message = hasExecutionStarted ? 'Planning steps…' : 'Handling…'
    return {
      status: 'PLANNING',
      message,
      primaryCta: noOp,
      secondaryCta: noOp,
    }
  }
  if (isExecuting && !needsYou) {
    // RULE 3: RECONNECTING if 2 heartbeats missed
    if (missedHeartbeats >= 2 || streamStatus === 'reconnecting') {
      return {
        status: 'EXECUTING',
        message: 'Reconnecting…',
        primaryCta: { action: 'RETRY_STREAM', label: 'Reconnect', payload: { goalId, runId: runIdVal } },
        secondaryCta: { action: 'STOP', label: 'Stop All', payload: {} },
      }
    }
    if (streamStatus === 'offline') {
      return {
        status: 'EXECUTING',
        message: "Offline. We're reconnecting to the operator",
        primaryCta: { action: 'RETRY_STREAM', label: 'Reconnect', payload: { goalId, runId: runIdVal } },
        secondaryCta: { action: 'STOP', label: 'Stop All', payload: {} },
      }
    }
    return {
      status: 'EXECUTING',
      message: 'Working…',
      primaryCta: noOp,
      secondaryCta: { action: 'STOP', label: 'Stop All', payload: {} },
    }
  }

  const errEv = lastEvent(events, 'error')
  if (errEv && errEv.data?.message) {
    const receiptRecovery = ensureReceiptRecovery(input, goalId, runIdVal)
    return {
      status: 'ERROR',
      message: String(errEv.data.message),
      userSafe: true,
      primaryCta: receiptRecovery.suggestedNextAction.action === 'retry' || (goalId && runIdVal)
        ? { action: 'RETRY_STREAM', label: receiptRecovery.suggestedNextAction.label, payload: { goalId, runId: runIdVal } }
        : noOp,
      secondaryCta: { action: 'NONE', label: 'Export trace', payload: { goalId, runId: runIdVal } },
      recoverySteps: receiptRecovery.recoverySteps,
      suggestedNextAction: receiptRecovery.suggestedNextAction,
      runId: runIdVal,
      goalId,
    }
  }

  // RULE 1: NO SILENCE GUARANTEE - If submitted recently but no events yet, show PLANNING
  // This prevents blank UI when loading becomes false before execution starts
  if (timeSinceSubmit > 0 && timeSinceSubmit < 10000 && events.length === 0 && !isExecuting) {
    return {
      status: 'PLANNING',
      message: 'Handling…',
      primaryCta: noOp,
      secondaryCta: noOp,
    }
  }

  return {
    status: 'IDLE',
    primaryCta: noOp,
    secondaryCta: null,
  }
}
