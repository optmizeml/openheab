/**
 * ExecutionUIModel: Single source of truth for UI state derivation.
 * 
 * Inputs:
 * - intentReceipt (local)
 * - submissionClock (timestamps)
 * - streamStatus
 * - events[] (from event-store, sorted and deduplicated)
 * - serverSnapshot (periodic GET /api/tasks/[id] or active run fetch)
 * - connectionState (ok/degraded/recovery)
 * 
 * Output:
 * - ui.status (IDLE | PLANNING | EXECUTING | VERIFYING | NEEDS_YOU | APPROVAL_REQUIRED | CLARIFY_INTENT | COMPLETED | ERROR | OFFLINE | RECOVERING)
 * - ui.title
 * - ui.subtitle
 * - ui.primaryAction
 * - ui.secondaryAction
 * - ui.progress (0..1 optional)
 * - ui.anchor (string key used by renderer)
 * - ui.debug (dev only)
 * 
 * Rules:
 * - Never return null.
 * - Never return IDLE if there is any in-flight submission OR any "active" serverSnapshot.
 * - Derivation must be deterministic and stable across refresh.
 */

import type { TracedEvent } from './ui-event-tracing'
import type { EventStore } from './event-store'
import { hasActiveExecution, getActiveRunId, getActiveGoalId } from './event-store'
import { buildReceiptAndRecovery } from './receipt-recovery'
import type { StepContract } from './step-contracts'

export type ExecutionPreference = 'assist' | 'execute'

export interface SubmissionClock {
  /** Timestamp when submit was called */
  submittedAt: number | null
  /** Timestamp of last event received */
  lastEventAt: number | null
  /** Current time for calculation */
  now: number
}

export interface ServerSnapshot {
  goalId?: string | null
  runId?: string | null
  status?: string | null
  terminal?: string | null
  needsYou?: { reason: string; instructions: string[]; runId: string; goalId: string; taskId?: string } | null
  approvalRequired?: boolean
  planMismatch?: {
    goalId: string
    runId: string
    alignment: { aligned: boolean; suggestion?: string; reason?: string }
    intentText: string
    options: { id: string; title?: string; label?: string; intentText: string }[]
  } | null
  /** Source tag for debugging */
  source?: 'snapshot' | 'stream'
}

export interface IntentReceipt {
  intentText?: string
  parsedGoal?: string
  domain?: string
  /** Immediate preview (generated locally, updated by backend) */
  preview?: {
    requested: string
    likelyDomain: string | null
    previewSteps: string[]
    expectedVerification: string
    requiresLogin?: boolean
    requiresApproval?: boolean
    highRiskDomain?: boolean
    goalType?: string
    timeExpectation?: 'quick' | 'moment' | 'minute'
    /** Whether this is still a preview (will be replaced by real plan) */
    isPreview: boolean
  }
}

export interface UIModelInput {
  /** Local intent receipt */
  intentReceipt: IntentReceipt | null
  /** Submission timing */
  submissionClock: SubmissionClock
  /** Stream connection status */
  streamStatus: 'connected' | 'reconnecting' | 'offline' | ''
  /** Event store (sorted, deduplicated) */
  eventStore: EventStore
  /** Server snapshot (from polling) */
  serverSnapshot: ServerSnapshot | null
  /** Connection health state */
  connectionState: 'normal' | 'degraded' | 'recovery'
  /** Execution preference */
  preference: ExecutionPreference
  /** Intent envelope for approval */
  intentEnvelope?: { userText: string; source: string; clientActionId: string; [k: string]: unknown } | null
  /** Number of missed heartbeats */
  missedHeartbeats?: number
}

export interface UIAction {
  action: 'APPROVE' | 'CONTINUE' | 'CLARIFY' | 'STOP' | 'RETRY_STREAM' | 'EDIT_REQUEST' | 'REPORT' | 'NONE'
  label: string
  payload?: unknown
}

export type UIModel =
  | { status: 'IDLE'; title: string; subtitle?: string; primaryAction: UIAction; secondaryAction: UIAction | null; anchor: string; debug?: Record<string, unknown> }
  | { status: 'PLANNING'; title: string; subtitle?: string; primaryAction: UIAction; secondaryAction: UIAction | null; anchor: string; progress?: number; receiptPreview?: IntentReceipt['preview']; debug?: Record<string, unknown> }
  | { status: 'EXECUTING'; title: string; subtitle?: string; primaryAction: UIAction; secondaryAction: UIAction | null; anchor: string; progress?: number; debug?: Record<string, unknown> }
  | { status: 'VERIFYING'; title: string; subtitle?: string; primaryAction: UIAction; secondaryAction: UIAction | null; anchor: string; progress?: number; debug?: Record<string, unknown> }
  | { status: 'NEEDS_YOU'; title: string; subtitle?: string; reason: string; instructions: string[]; runId: string; goalId: string; taskId?: string; primaryAction: UIAction; secondaryAction: UIAction | null; anchor: string; debug?: Record<string, unknown> }
  | { status: 'APPROVAL_REQUIRED'; title: string; subtitle?: string; message: string; planPreview?: unknown; intentEnvelope?: unknown; primaryAction: UIAction; secondaryAction: UIAction | null; anchor: string; debug?: Record<string, unknown> }
  | { status: 'CLARIFY_INTENT'; title: string; subtitle?: string; message: string; planMismatch: NonNullable<ServerSnapshot['planMismatch']>; primaryAction: UIAction; secondaryAction: UIAction | null; anchor: string; debug?: Record<string, unknown> }
  | { status: 'COMPLETED'; title: string; subtitle?: string; message: string; terminalSnapshot: { runId: string; goalId: string; terminal: string; proofAnchorCount?: number; verificationInstructions?: string }; primaryAction: UIAction; secondaryAction: UIAction | null; anchor: string; progress?: number; debug?: Record<string, unknown> }
  | { status: 'ERROR'; title: string; subtitle?: string; message: string; userSafe?: boolean; primaryAction: UIAction; secondaryAction: UIAction | null; anchor: string; recoverySteps?: string[]; runId?: string; goalId?: string; debug?: Record<string, unknown> }
  | { status: 'OFFLINE'; title: string; subtitle?: string; message: string; primaryAction: UIAction; secondaryAction: UIAction | null; anchor: string; debug?: Record<string, unknown> }
  | { status: 'RECOVERING'; title: string; subtitle?: string; message: string; primaryAction: UIAction; secondaryAction: UIAction | null; anchor: string; recoveryOptions?: Array<{ label: string; action: string; payload?: unknown }>; debug?: Record<string, unknown> }

const noOp: UIAction = { action: 'NONE', label: '' }

function lastEventByKind(events: TracedEvent[], kind: string): TracedEvent | undefined {
  for (let i = events.length - 1; i >= 0; i--) {
    if (events[i].kind === kind) return events[i]
  }
  return undefined
}

function hasEventKind(events: TracedEvent[], kind: string): boolean {
  return events.some((e) => e.kind === kind)
}

function lastStepContractFromEvents(events: TracedEvent[]): StepContract | undefined {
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

/**
 * Derive UI model from inputs. Deterministic and stable.
 */
export function deriveUIModel(input: UIModelInput): UIModel {
  const {
    intentReceipt,
    submissionClock,
    streamStatus,
    eventStore,
    serverSnapshot,
    connectionState,
    preference,
    intentEnvelope,
    missedHeartbeats = 0,
  } = input

  const events = eventStore.eventsSorted
  const timeSinceSubmit = submissionClock.submittedAt ? submissionClock.now - submissionClock.submittedAt : 0
  const timeSinceLastEvent = submissionClock.lastEventAt ? submissionClock.now - submissionClock.lastEventAt : timeSinceSubmit

  const goalId = getActiveGoalId(eventStore) ?? serverSnapshot?.goalId ?? null
  const runId = getActiveRunId(eventStore) ?? serverSnapshot?.runId ?? null
  const hasActive = hasActiveExecution(eventStore) || (serverSnapshot?.runId && !serverSnapshot?.terminal)

  // RULE: Never return IDLE if there is any in-flight submission OR any "active" serverSnapshot
  const isInFlight = submissionClock.submittedAt !== null || hasActive || serverSnapshot?.runId !== null
  
  // Progress bands based on status (PHASE 4)
  const getProgressBand = (status: string): number | undefined => {
    switch (status) {
      case 'PLANNING': return 0.15
      case 'EXECUTING': return 0.55
      case 'VERIFYING': return 0.85
      case 'COMPLETED': return 1.0
      default: return undefined
    }
  }

  // Check for upgrade required
  const upgradeEv = lastEventByKind(events, 'upgrade_required')
  if (upgradeEv && goalId && runId) {
    return {
      status: 'NEEDS_YOU',
      title: 'Upgrade Required',
      subtitle: "You've hit your limit. Upgrade to continue.",
      reason: 'CONFIRMATION',
      instructions: ["You've hit your limit. Upgrade to continue."],
      runId,
      goalId,
      primaryAction: { action: 'NONE', label: 'Upgrade', payload: { openPricing: true } },
      secondaryAction: { action: 'NONE', label: 'Not now', payload: { dismissUpgrade: true } },
      anchor: 'upgrade_required',
    }
  }

  // Check server snapshot for needsYou
  if (serverSnapshot?.needsYou) {
    const receiptRecovery = buildReceiptAndRecovery(
      { runId: serverSnapshot.needsYou.runId, goalId: serverSnapshot.needsYou.goalId, terminal: 'NEEDS_YOU' },
      undefined,
      undefined
    )
    const isPairBrowser = serverSnapshot.needsYou.reason === 'pair_browser'
    return {
      status: 'NEEDS_YOU',
      title: 'Action Required',
      subtitle: serverSnapshot.needsYou.instructions[0],
      reason: serverSnapshot.needsYou.reason,
      instructions: serverSnapshot.needsYou.instructions,
      runId: serverSnapshot.needsYou.runId,
      goalId: serverSnapshot.needsYou.goalId,
      taskId: serverSnapshot.needsYou.taskId,
      primaryAction: isPairBrowser
        ? { action: 'NONE', label: 'Open Settings → Browser', payload: { openSettingsBrowser: true } }
        : { action: 'CONTINUE', label: receiptRecovery.suggestedNextAction.label, payload: { runId: serverSnapshot.needsYou.runId, goalId: serverSnapshot.needsYou.goalId, taskId: serverSnapshot.needsYou.taskId } },
      secondaryAction: isPairBrowser ? null : { action: 'STOP', label: 'Stop All', payload: {} },
      anchor: `needs_you_${serverSnapshot.needsYou.reason}`,
    }
  }

  // Check for plan mismatch
  const planMismatch = serverSnapshot?.planMismatch ?? (lastEventByKind(events, 'plan_mismatch')?.data as ServerSnapshot['planMismatch'] | undefined)
  if (planMismatch && !planMismatch.alignment.aligned) {
    return {
      status: 'CLARIFY_INTENT',
      title: 'Clarification Needed',
      subtitle: planMismatch.alignment.suggestion ?? "Plan doesn't match your request. Pick an option.",
      message: planMismatch.alignment.suggestion ?? "Plan doesn't match your request. Pick an option.",
      planMismatch,
      primaryAction: { action: 'CLARIFY', label: 'Use option', payload: planMismatch },
      secondaryAction: { action: 'EDIT_REQUEST', label: 'Edit request', payload: {} },
      anchor: 'clarify_intent',
    }
  }

  // Check for terminal snapshot
  const terminalSnapshot = serverSnapshot?.terminal
    ? { runId: runId!, goalId: goalId!, terminal: serverSnapshot.terminal }
    : lastEventByKind(events, 'execution_completed')?.data as { runId: string; goalId: string; terminal: string } | undefined

  if (terminalSnapshot && (terminalSnapshot.terminal === 'COMPLETE_WITH_PROOF' || terminalSnapshot.terminal === 'NEEDS_VERIFICATION' || terminalSnapshot.terminal === 'COMPLETE')) {
    const receiptRecovery = buildReceiptAndRecovery(
      { runId: terminalSnapshot.runId, goalId: terminalSnapshot.goalId, terminal: terminalSnapshot.terminal },
      undefined,
      undefined
    )
    return {
      status: 'COMPLETED',
      title: 'Completed',
      subtitle: 'Done.',
      message: 'Done.',
      terminalSnapshot: {
        runId: terminalSnapshot.runId,
        goalId: terminalSnapshot.goalId,
        terminal: terminalSnapshot.terminal,
      },
      primaryAction: noOp,
      secondaryAction: noOp,
      anchor: 'completed',
      progress: getProgressBand('COMPLETED'), // Only show 100% when verified completion
      debug: { terminal: terminalSnapshot.terminal },
    }
  }

  // Check for approval required
  if ((serverSnapshot?.approvalRequired || hasEventKind(events, 'approval_required')) && intentEnvelope) {
    return {
      status: 'APPROVAL_REQUIRED',
      title: 'Approval Required',
      subtitle: 'Approve to execute this plan.',
      message: 'Approve to execute this plan.',
      planPreview: undefined,
      intentEnvelope,
      primaryAction: { action: 'APPROVE', label: 'Approve & Execute', payload: { intentEnvelope, goalId, runId } },
      secondaryAction: { action: 'EDIT_REQUEST', label: 'Edit request', payload: {} },
      anchor: 'approval_required',
    }
  }

  // RULE 3: HEARTBEAT - 2 missed → RECONNECTING, 5 missed → OFFLINE
  if (missedHeartbeats >= 5 && (hasActive || isInFlight)) {
    return {
      status: 'OFFLINE',
      title: 'Connection Lost',
      subtitle: "We're reconnecting to the operator",
      message: "We're reconnecting to the operator",
      primaryAction: { action: 'RETRY_STREAM', label: 'Retry', payload: { goalId, runId } },
      secondaryAction: { action: 'STOP', label: 'Cancel attempt', payload: {} },
      anchor: 'offline_heartbeat',
      debug: { missedHeartbeats },
    }
  }

  // RULE 1: RECOVERY state (>15s since submit with no events)
  if (connectionState === 'recovery' && timeSinceSubmit > 15000 && timeSinceLastEvent > 15000) {
    return {
      status: 'RECOVERING',
      title: 'Reconnecting',
      subtitle: "We're reconnecting to the operator",
      message: "We're reconnecting to the operator",
      primaryAction: { action: 'RETRY_STREAM', label: 'Retry', payload: { goalId, runId } },
      secondaryAction: { action: 'STOP', label: 'Cancel attempt', payload: {} },
      anchor: 'recovering',
      recoveryOptions: [
        { label: 'Retry', action: 'RETRY_STREAM', payload: { goalId, runId } },
        { label: 'Report issue', action: 'REPORT', payload: { goalId, runId } },
        { label: 'Cancel attempt', action: 'STOP', payload: {} },
      ],
      debug: { timeSinceSubmit, timeSinceLastEvent },
    }
  }

  // RULE 1: DEGRADED state (5s since submit with no events)
  if (connectionState === 'degraded' && timeSinceSubmit > 5000 && timeSinceLastEvent > 5000) {
    return {
      status: 'OFFLINE',
      title: 'Connection Issue',
      subtitle: "We're reconnecting to the operator",
      message: "We're reconnecting to the operator",
      primaryAction: { action: 'RETRY_STREAM', label: 'Retry', payload: { goalId, runId } },
      secondaryAction: { action: 'STOP', label: 'Stop All', payload: {} },
      anchor: 'offline_degraded',
      debug: { timeSinceSubmit, timeSinceLastEvent },
    }
  }

  // If in flight but no events yet, show PLANNING with receipt preview
  if (isInFlight && events.length === 0) {
    return {
      status: 'PLANNING',
      title: 'Planning',
      subtitle: intentReceipt?.intentText ? `Handling: ${intentReceipt.intentText.substring(0, 60)}${intentReceipt.intentText.length > 60 ? '…' : ''}` : 'Handling…',
      primaryAction: noOp,
      secondaryAction: noOp,
      anchor: 'planning_no_events',
      progress: getProgressBand('PLANNING'),
      receiptPreview: intentReceipt?.preview || undefined,
      debug: { timeSinceSubmit },
    }
  }

  // If execution started but not completed
  const hasStarted = hasEventKind(events, 'execution_started')
  const isExecuting = hasStarted && !hasEventKind(events, 'execution_completed')

  if (isExecuting) {
    // RULE 3: RECONNECTING if 2 heartbeats missed
    if (missedHeartbeats >= 2 || streamStatus === 'reconnecting') {
      return {
        status: 'EXECUTING',
        title: 'Executing',
        subtitle: 'Reconnecting…',
        primaryAction: { action: 'RETRY_STREAM', label: 'Reconnect', payload: { goalId, runId } },
        secondaryAction: { action: 'STOP', label: 'Stop All', payload: {} },
        anchor: 'executing_reconnecting',
        progress: getProgressBand('EXECUTING'), // Freeze progress during reconnect
        debug: { missedHeartbeats, streamStatus },
      }
    }
    // Precedence: when executing=true, status is EXECUTING even if stream is offline (preserve state)
    if (streamStatus === 'offline') {
      return {
        status: 'EXECUTING',
        title: 'Executing',
        subtitle: "Offline. We're reconnecting to the operator",
        primaryAction: { action: 'RETRY_STREAM', label: 'Reconnect', payload: { goalId, runId } },
        secondaryAction: { action: 'STOP', label: 'Stop All', payload: {} },
        anchor: 'offline_executing',
        progress: getProgressBand('EXECUTING'),
        debug: { streamStatus },
      }
    }
    return {
      status: 'EXECUTING',
      title: 'Executing',
      subtitle: 'Working…',
      primaryAction: noOp,
      secondaryAction: { action: 'STOP', label: 'Stop All', payload: {} },
      anchor: 'executing',
      progress: getProgressBand('EXECUTING'),
    }
  }

  // Check for error
  const errEv = lastEventByKind(events, 'error')
  if (errEv && errEv.data?.message) {
    const contract = lastStepContractFromEvents(events)
    const receiptRecovery = buildReceiptAndRecovery(
      { runId: runId ?? undefined, goalId: goalId ?? undefined },
      errEv as any,
      contract
    )
    return {
      status: 'ERROR',
      title: 'Error',
      subtitle: String(errEv.data.message),
      message: String(errEv.data.message),
      userSafe: true,
      primaryAction: receiptRecovery.suggestedNextAction.action === 'retry' || (goalId && runId)
        ? { action: 'RETRY_STREAM', label: receiptRecovery.suggestedNextAction.label, payload: { goalId, runId } }
        : noOp,
      secondaryAction: { action: 'NONE', label: 'Export trace', payload: { goalId, runId } },
      recoverySteps: receiptRecovery.recoverySteps,
      runId: runId ?? undefined,
      goalId: goalId ?? undefined,
      anchor: 'error',
      debug: { errorKind: errEv.kind },
    }
  }

  // RULE: Never return IDLE if there is any in-flight submission OR any "active" serverSnapshot
  if (isInFlight) {
    return {
      status: 'PLANNING',
      title: 'Planning',
      subtitle: 'Handling…',
      primaryAction: noOp,
      secondaryAction: noOp,
      anchor: 'planning_in_flight',
      progress: getProgressBand('PLANNING'),
      receiptPreview: intentReceipt?.preview || undefined,
      debug: { timeSinceSubmit, hasActive },
    }
  }

  // Truly idle
  return {
    status: 'IDLE',
    title: 'Ready',
    subtitle: undefined,
    primaryAction: noOp,
    secondaryAction: null,
    anchor: 'idle',
  }
}
