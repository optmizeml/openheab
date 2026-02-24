/**
 * ExecuteOS Core Engine - Universal Execution System
 * Single entry point: executeGoal
 * All goals (fixed and custom) flow through the same execution pipeline
 */

import { createClient } from '@/lib/supabase/server'
import { generateExecutionPlan, ExecutionConstraints } from './planner'
import type { ExecutionPlanCanonical, PlanStepCanonical } from './types/canonical'
import { checkCapability, executeCapability, ExecutionContext as CapabilityExecutionContext } from './capabilities'
import { evaluateExecutionRequest, ExecutionBlockedByGovernor, isSideEffectCapability } from './execution-governor'
import { determineExecutionMode, shouldPauseExecution, getUserActionCTA, ExecutionContext as PolicyExecutionContext } from './execution-policy'
import { isClosedBetaEnabled, anonymizeUserId } from './beta-mode'
import { classifyIntent, isExecutionAllowed as isIntentExecutionAllowed, getExecutionBlockedMessage as getIntentBlockedMessage, type IntentMode } from './intent-gating'
import { routeIntent, isExecutionAllowed, getExecutionBlockedMessage, type RouterOutput } from './router'
import { logRoutingTrace } from './routing-trace'
import { handleThink, handlePrepare } from './mode-handlers'
import { handleCancellation, handleNetworkFailure, handleOAuthExpiration, handleModelTimeout, handleStopAll, checkDuplicateAction } from './chaos-hardening'
import type { EventKindCanonical } from './types/canonical'
import { eventKindToDbKind } from './types/adapters'

export type GoalType = 'GET_CLIENTS' | 'APPLY_JOBS' | 'RUN_SOCIAL' | 'CUSTOM_EXECUTION'
export type GoalStatus = 'pending' | 'running' | 'paused' | 'completed' | 'failed'
export type ExecutionRunStatus = 'running' | 'completed' | 'failed' | 'canceled'

export { RunAlreadyActiveError } from './active-run'

export interface GoalInput {
  [key: string]: any
}

export interface ExecutionEvent {
  kind: EventKindCanonical
  message: string
  data?: Record<string, any>
}

export interface ExecutionResult {
  goalId: string
  runId: string
  success: boolean
  error?: string
}

/**
 * Generate intentText for fixed goals
 */
function generateIntentText(goalType: GoalType, input: GoalInput): string {
  switch (goalType) {
    case 'GET_CLIENTS':
      return `Get paying clients via ${input.channel || 'email'} outreach for ${input.offer || 'my service'}. Target: ${input.idealCustomer || input.targetCustomer || 'ideal customers'}.`
    case 'APPLY_JOBS':
      const roles = Array.isArray(input.roles) ? input.roles.join(', ') : input.roles || 'jobs'
      return `Apply to ${roles} positions in ${input.location || 'specified locations'}.`
    case 'RUN_SOCIAL':
      return `Run social media content for ${input.niche || 'my brand'} on ${input.platform || 'all platforms'} with ${input.tone || 'professional'} tone.`
    case 'CUSTOM_EXECUTION':
      return input.intentText || input.intent || 'Custom execution goal'
    default:
      return `Execute ${goalType} goal`
  }
}

/**
 * Execute a goal
 * This is the single entry point for all goal execution
 */
export async function executeGoal(
  userId: string,
  goalType: GoalType,
  input: GoalInput
): Promise<ExecutionResult> {
  const supabase = await createClient()

  // Generate intentText (always present, even for fixed goals)
  const intentText = generateIntentText(goalType, input)

  // UNIVERSAL RESPONSIBILITY: Create Responsibility object for this goal
  const { createResponsibilityFromGoal } = await import('./responsibility-model')
  let responsibility
  try {
    // We'll create the responsibility after goal is created (need goalId)
    // For now, just prepare the classification
  } catch (error) {
    // If responsibility creation fails, continue with goal execution
    console.error('Failed to create responsibility:', error)
  }
  
  // Extract constraints from input (including recurrence)
  const constraints: ExecutionConstraints = {
    speed: input.speed || 'normal',
    budget: input.budget,
    riskTolerance: input.riskTolerance || 'medium',
    platforms: input.platforms,
    maxSteps: input.maxSteps || 10,
    recurrence: input.recurrence || 'once',
  }

  // Calculate next_run_at for recurring goals
  let nextRunAt: string | null = null
  if (constraints.recurrence && constraints.recurrence !== 'once') {
    const now = new Date()
    switch (constraints.recurrence) {
      case 'daily':
        now.setDate(now.getDate() + 1)
        break
      case 'weekly':
        now.setDate(now.getDate() + 7)
        break
      case 'monthly':
        now.setMonth(now.getMonth() + 1)
        break
      case 'forever':
        // For forever, set next run immediately after completion
        now.setMinutes(now.getMinutes() + 1)
        break
    }
    nextRunAt = now.toISOString()
  }

  // Create goal
  const { data: goal, error: goalError } = await supabase
    .from('goals')
    .insert({
      user_id: userId,
      type: goalType,
      status: 'pending',
      input_json: input,
      intent_text: intentText,
      constraints_json: constraints,
      recurrence: constraints.recurrence || 'once',
      next_run_at: nextRunAt,
    })
    .select()
    .single()

  if (goalError || !goal) {
    throw new Error(`Failed to create goal: ${goalError?.message}`)
  }

  const { getActiveRunForGoal, RunAlreadyActiveError } = await import('./active-run')
  const { logRunObservability: logObsExecute } = await import('./observability-run')
  const active = await getActiveRunForGoal(supabase, goal.id)
  if (active) {
    logObsExecute('RUN_REJECTED_DUPLICATE', { goalId: goal.id, runId: active.runId, timestamp: new Date().toISOString() })
    throw new RunAlreadyActiveError(goal.id, active.runId)
  }

  // PHASE 4: Create execution run (needed for event tracking)
  // Note: THINK/PREPARE modes will return early in executeGoalPipeline
  // but we still need the run for event emission
  const { data: run, error: runError } = await supabase
    .from('execution_runs')
    .insert({
      goal_id: goal.id,
      status: 'running',
    })
    .select()
    .single()

  if (runError || !run) {
    throw new Error(`Failed to create execution run: ${runError?.message}`)
  }

  const { registerRun } = await import('./run-state')
  registerRun(run.id, goal.id)
  logObsExecute('RUN_CREATED', { goalId: goal.id, runId: run.id, timestamp: new Date().toISOString() })

  // Update goal status
  await supabase
    .from('goals')
    .update({
      status: 'running',
      started_at: new Date().toISOString(),
    })
    .eq('id', goal.id)

  // Emit intent received event
  await emitEvent(run.id, goal.id, {
    kind: 'intent_received',
    message: `Got it. I'll handle: ${intentText}`,
    data: { intentText, goalType },
  }, userId)

  // Execute goal pipeline (async, non-blocking)
  executeGoalPipeline(goal.id, run.id, goalType, input, intentText, constraints, userId, supabase).catch(async (error: any) => {
    console.error(`Error executing goal ${goal.id}:`, error)
    const isFatalInvariant = error?.message?.includes('INVARIANT_VIOLATION') || error?.message?.includes('DOUBLE_TERMINAL_ATTEMPT')
    if (isFatalInvariant) {
      try {
        await insertFatalInvariantEvent(supabase, goal.id, run.id, error.message)
      } catch (e) {
        console.error('Failed to insert FATAL_INVARIANT event:', e)
      }
    }
    let errorMessage = 'I couldn\'t complete this.'
    if (error.message && (error.message.includes('expired') || error.message.includes('token'))) {
      errorMessage = 'I couldn\'t complete this. Your connection may have expired. Please reconnect.'
    } else if (error.message) {
      errorMessage = `I couldn't complete this. ${error.message}`
    }
    if (!isFatalInvariant) {
      try {
        await emitEvent(run.id, goal.id, {
          kind: 'error',
          message: errorMessage,
          data: { error: error.message },
        }, userId)
      } catch {
        // Run may already be terminal
      }
    }
    await supabase
      .from('execution_runs')
      .update({
        status: 'failed',
        ended_at: new Date().toISOString(),
        error: error.message,
      })
      .eq('id', run.id)

    await supabase
      .from('goals')
      .update({
        status: 'failed',
        error_message: error.message,
      })
      .eq('id', goal.id)

    // Send notification for goal failure
    try {
      const { sendNotification } = await import('@/lib/notifications/notification-service')
      await sendNotification({
        userId,
        type: 'goal_failed',
        title: 'Goal Failed',
        message: `Your goal "${intentText.substring(0, 50)}${intentText.length > 50 ? '...' : ''}" encountered an error.`,
        priority: 'high',
        metadata: {
          goalId: goal.id,
          runId: run.id,
          error: error.message,
        },
      })
    } catch (notifError) {
      console.warn('Failed to send goal failure notification:', notifError)
    }
  })

  return {
    goalId: goal.id,
    runId: run.id,
    success: true,
  }
}

/** IntentEnvelope type for createGoalFromIntent (reliability: single execution path) */
export type IntentEnvelopeForGoal = {
  userText: string
  normalizedText?: string
  source: string
  clientActionId: string
  timestamp?: string
  [key: string]: unknown
}

/**
 * Create goal and run from IntentEnvelope. Used when conversation stream returns EXECUTE.
 * Guarantees: execution never starts without goalId; intent is persisted.
 */
export async function createGoalFromIntent(
  userId: string,
  intentEnvelope: IntentEnvelopeForGoal,
  inputOverrides?: Partial<GoalInput>,
  runMetadata?: {
    selectedAction?: import('./action-selector').SelectedAction
    intentReceipt?: { parsedGoal?: string; domain?: string; mode?: string; confidence?: unknown; needsClarification?: boolean }
    intentText?: string
  }
): Promise<{ goalId: string; runId: string }> {
  const supabase = await createClient()
  const intentText = (intentEnvelope.normalizedText || intentEnvelope.userText || '').trim() || 'Custom execution'
  const input: GoalInput = {
    intentText,
    intent: intentText,
    speed: 'normal',
    riskTolerance: 'medium',
    maxSteps: 15,
    ...inputOverrides,
  }
  const goalType: GoalType = 'CUSTOM_EXECUTION'
  const constraints: ExecutionConstraints = {
    speed: input.speed || 'normal',
    riskTolerance: input.riskTolerance || 'medium',
    maxSteps: input.maxSteps || 10,
    recurrence: 'once',
  }

  const { data: goal, error: goalError } = await supabase
    .from('goals')
    .insert({
      user_id: userId,
      type: goalType,
      status: 'pending',
      input_json: input,
      intent_text: intentText,
      constraints_json: constraints,
      recurrence: 'once',
    })
    .select()
    .single()

  if (goalError || !goal) {
    throw new Error(`Execution cannot start without goal: ${goalError?.message || 'goal creation failed'}`)
  }

  const { getActiveRunForGoal, RunAlreadyActiveError } = await import('./active-run')
  const { logRunObservability: logObsCreate } = await import('./observability-run')
  const active = await getActiveRunForGoal(supabase, goal.id)
  if (active) {
    logObsCreate('RUN_REJECTED_DUPLICATE', { goalId: goal.id, runId: active.runId, timestamp: new Date().toISOString() })
    throw new RunAlreadyActiveError(goal.id, active.runId)
  }

  const { data: run, error: runError } = await supabase
    .from('execution_runs')
    .insert({ goal_id: goal.id, status: 'running' })
    .select()
    .single()

  if (runError || !run) {
    throw new Error(`Execution cannot start without run: ${runError?.message || 'run creation failed'}`)
  }

  const { registerRun } = await import('./run-state')
  registerRun(run.id, goal.id)
  logObsCreate('RUN_CREATED', { goalId: goal.id, runId: run.id, timestamp: new Date().toISOString() })

  const { buildRunMetadata } = await import('./run-metadata')
  const meta = buildRunMetadata({
    existing: (run as any)?.metadata,
    selectedAction: runMetadata?.selectedAction,
    intentReceipt: runMetadata?.intentReceipt,
    intentText: runMetadata?.intentText ?? intentText,
  })
  await supabase.from('execution_runs').update({ metadata: meta }).eq('id', run.id)

  await supabase
    .from('goals')
    .update({ status: 'running', started_at: new Date().toISOString() })
    .eq('id', goal.id)

  try {
    const { persistIntentEnvelope } = await import('./persist-intent')
    await persistIntentEnvelope(supabase, userId, intentEnvelope as import('./intent-envelope').IntentEnvelope, {
      goalId: goal.id,
      runId: run.id,
    })
  } catch (e) {
    console.warn('Intent persist failed:', (e as Error).message)
  }

  await emitEvent(run.id, goal.id, {
    kind: 'intent_received',
    message: `Got it. I'll handle: ${intentText.substring(0, 100)}${intentText.length > 100 ? '...' : ''}`,
    data: { intentText, goalType },
  }, userId)

  executeGoalPipeline(goal.id, run.id, goalType, input, intentText, constraints, userId, supabase).catch(async (error: any) => {
    console.error(`Error executing goal ${goal.id}:`, error)
    const isFatalInvariant = error?.message?.includes('INVARIANT_VIOLATION') || error?.message?.includes('DOUBLE_TERMINAL_ATTEMPT')
    if (isFatalInvariant) {
      try {
        await insertFatalInvariantEvent(supabase, goal.id, run.id, error.message)
      } catch (e) {
        console.error('Failed to insert FATAL_INVARIANT event:', e)
      }
    }
    if (!isFatalInvariant) {
      try {
        await emitEvent(run.id, goal.id, { kind: 'error', message: error.message || "I couldn't complete this.", data: { error: error.message } }, userId)
      } catch {
        // Run may already be terminal
      }
      // AUTONOMOUS OPERATOR CORE: Persistent case + retry ladder on failure (or update case_retry attempt)
      try {
        const { onRunFailure } = await import('@/lib/autonomous/integration')
        const { data: runRow } = await supabase.from('execution_runs').select('metadata').eq('id', run.id).single()
        const runMeta = (runRow as any)?.metadata
        const persistentCaseId = runMeta?.source === 'case_retry' ? runMeta.persistentCaseId : undefined
        const { data: respRow } = await supabase.from('responsibilities').select('id').eq('goal_id', goal.id).limit(1).single()
        await onRunFailure({
          runId: run.id,
          goalId: goal.id,
          responsibilityId: respRow?.id,
          persistentCaseId,
          targetState: (input as Record<string, unknown>) || {},
          strategyUsed: runMeta?.retryStep ?? 'native',
          outcome: 'error',
          details: { error: error.message },
        })
      } catch (e) {
        console.warn('Autonomous operator onRunFailure failed:', e)
      }
    }
    await supabase.from('execution_runs').update({ status: 'failed', ended_at: new Date().toISOString(), error: error.message }).eq('id', run.id)
    const { clearLeaderLease } = await import('./run-leader')
    await clearLeaderLease(run.id, supabase)
    await supabase.from('goals').update({ status: 'failed', error_message: error.message }).eq('id', goal.id)
  })

  return { goalId: goal.id, runId: run.id }
}

/** Insert FATAL_INVARIANT diagnostic event (raw insert; do not use emitEvent to avoid re-entrancy). */
export async function insertFatalInvariantEvent(
  supabase: Awaited<ReturnType<typeof createClient>>,
  goalId: string,
  runId: string,
  reason: string
): Promise<void> {
  const timestamp = new Date().toISOString()
  await supabase.from('execution_events').insert({
    run_id: runId,
    goal_id: goalId,
    kind: 'info',
    message: 'FATAL_INVARIANT',
    data_json: { type: 'FATAL_INVARIANT', goalId, runId, reason, timestamp },
  })
  const { logRunObservability } = await import('./observability-run')
  logRunObservability('FATAL_INVARIANT', { goalId, runId, timestamp, reason })
}

/** Run reconciler: last event timestamp per runId (for 30s heartbeat) */
export const runLastEventAt = new Map<string, number>()

const NEEDS_YOU_INSTRUCTION = "I couldn't safely finish this automatically. Confirm or complete this step."

/**
 * Single terminalization path for NEEDS_YOU. Use this for strategy timeout, step stall, run timeout.
 * Idempotent: no-op if run already terminal. Emits execution_paused once, persists run/goal, cleans up.
 */
export async function setNeedsYouTerminal(
  goalId: string,
  runId: string,
  instruction: string,
  reason: string,
  userId: string,
  supabase?: Awaited<ReturnType<typeof createClient>>
): Promise<void> {
  const { assertRunBelongsToGoal, isTerminal, markTerminal, cleanupRun } = await import('./run-state')
  const { getCurrentStrategy, cleanupRunLiveness, clearStrategySwitchLock } = await import('./liveness')
  const { logRunObservability } = await import('./observability-run')
  assertRunBelongsToGoal(runId, goalId)
  if (isTerminal(runId)) return
  const currentStrategy = getCurrentStrategy(runId) ?? 'native'
  try {
    const { normalizePausePayload } = await import('./pause-reasons')
    const pauseData = normalizePausePayload({
      instruction,
      reason,
      currentStrategy,
      message: instruction,
      nextStep: 'Complete this step or tell me how to continue.',
    })
    await emitEvent(runId, goalId, {
      kind: 'execution_paused',
      message: pauseData.message,
      data: { ...pauseData, instruction, reason, currentStrategy },
    }, userId)
  } catch (e: any) {
    if (e?.message === 'DOUBLE_TERMINAL_ATTEMPT') return
    throw e
  }
  const client = supabase ?? await createClient()
  const { data: runRow } = await client.from('execution_runs').select('metadata').eq('id', runId).single()
  const meta = (runRow as any)?.metadata || {}
  await client.from('execution_runs').update({
    status: 'completed',
    ended_at: new Date().toISOString(),
    metadata: { ...meta, terminal: 'NEEDS_YOU', reason, needs_you_instruction: instruction },
  }).eq('id', runId)
  const { clearLeaderLease } = await import('./run-leader')
  await clearLeaderLease(runId, client)
  await client.from('goals').update({ status: 'paused' }).eq('id', goalId)
  try {
    markTerminal(runId)
  } catch {
    // already terminal
  }
  cleanupRun(runId)
  cleanupRunLiveness(runId)
  clearStrategySwitchLock(runId)
  runLastEventAt.delete(runId)
  logRunObservability('TERMINAL_SET', { goalId, runId, timestamp: new Date().toISOString(), terminal: 'NEEDS_YOU', reason })
  
  // PHASE 7: Emit SLA event for manual assist
  try {
    const { emitSLAEvent } = await import('@/lib/enterprise/sla-events')
    const { data: goalData } = await client.from('goals').select('organization_id').eq('id', goalId).single()
    await emitSLAEvent('ManualAssistRequired', {
      runId,
      organizationId: goalData?.organization_id,
      userId,
    })
  } catch (error) {
    // Non-fatal
  }
}

const TERMINAL_EVENT_KINDS = ['execution_completed', 'execution_paused', 'error', 'FAILED', 'NEEDS_YOU', 'NEEDS_VERIFICATION', 'COMPLETE_WITH_PROOF']

/**
 * Emit an execution event. Invariant: runId must belong to goalId; do not emit non-terminal events to a terminal run.
 */
export async function emitEvent(
  runId: string,
  goalId: string,
  event: ExecutionEvent,
  userId?: string
): Promise<void> {
  const { assertRunOwnership, setLastEmittedKind, markTerminal } = await import('./run-state')
  const isTerminalEvent = TERMINAL_EVENT_KINDS.includes(event.kind) || !!(event.data as any)?.terminal
  assertRunOwnership(goalId, runId, { requireNotTerminal: !isTerminalEvent })
  runLastEventAt.set(runId, Date.now())
  const kind = (event.data as any)?.status ?? event.kind
  setLastEmittedKind(runId, kind)
  if (isTerminalEvent) {
    markTerminal(runId)
  }

  const supabase = await createClient()

  // Tag with beta=true if closed beta is enabled
  const beta = isClosedBetaEnabled()
  const eventData = {
    ...(event.data || {}),
    ...(beta ? { beta: true } : {}),
  }

  // Map canonical event kind to DB event kind (DB constraint only allows subset)
  const dbKind = eventKindToDbKind(event.kind)
  const canonicalStepId = (event.data as any)?.step_id ?? (event.data as any)?.stepId ?? null

  await supabase
    .from('execution_events')
    .insert({
      run_id: runId,
      goal_id: goalId,
      kind: dbKind,
      message: event.message,
      data_json: eventData,
      ...(canonicalStepId != null ? { step_id: canonicalStepId } : {}),
    })

  const nowIso = new Date().toISOString()
  const { data: runMeta } = await supabase.from('execution_runs').select('metadata').eq('id', runId).single()
  const runMetadata = (runMeta as any)?.metadata || {}
  await supabase
    .from('execution_runs')
    .update({ metadata: { ...runMetadata, lastEventAt: nowIso } })
    .eq('id', runId)
  
  // Log beta interaction if enabled
  if (beta && userId) {
    await logBetaInteraction(userId, goalId, runId, event.kind, event.message)
  }
}

/** Per-run TTL for "Adjusting approach…": emit only once per 30s per strategy switch window. */
const adjustingApproachEmittedAt = new Map<string, number>()
const ADJUSTING_APPROACH_TTL_MS = 30000

const LEADER_RENEW_MS = 15 * 1000

/** Registry so cleanupLocalExecution can stop heartbeat/renewal for a run (e.g. on demotion). */
const stopHeartbeatRegistry = new Map<string, (opts?: { demoteOnly?: boolean }) => void>()
/** Runs that exited cleanly due to loss of lease; finally should skip full teardown (no markTerminal). */
const demotedRuns = new Set<string>()

/**
 * Clean exit when this process is no longer leader: stop timers, clear all per-run memory. Does not set terminal in DB.
 */
export function cleanupLocalExecution(runId: string): void {
  demotedRuns.add(runId)
  const stop = stopHeartbeatRegistry.get(runId)
  if (stop) {
    stop({ demoteOnly: true })
    stopHeartbeatRegistry.delete(runId)
  }
  adjustingApproachEmittedAt.delete(runId)
  runLastEventAt.delete(runId)
  import('./run-leader').then(({ clearLeaderCache }) => clearLeaderCache(runId)).catch(() => {})
  import('./liveness').then(({ cleanupRunLiveness, clearStrategySwitchLock }) => {
    cleanupRunLiveness(runId)
    clearStrategySwitchLock(runId)
  }).catch(() => {})
  import('./run-state').then(({ cleanupRun }) => cleanupRun(runId)).catch(() => {})
}

/**
 * Returns true if this process should stop (not leader); cleanup and exit. Does NOT attempt acquire.
 * Use in step loop only (leader is already running the pipeline).
 */
export async function exitUnlessLeader(
  runId: string,
  _goalId: string,
  supabase: Awaited<ReturnType<typeof createClient>>,
  _reason: string
): Promise<boolean> {
  const { isLeader } = await import('./run-leader')
  if (!(await isLeader(runId, supabase))) {
    cleanupLocalExecution(runId)
    return true
  }
  return false
}

/**
 * Returns true if this process should stop (not leader and failed to acquire); cleanup and exit.
 * Use only in heartbeat and watchdog (leadership mechanisms that may acquire).
 */
export async function exitUnlessLeaderOrAcquire(
  runId: string,
  goalId: string,
  supabase: Awaited<ReturnType<typeof createClient>>,
  _reason: string
): Promise<boolean> {
  const { isLeader, tryAcquireOrRenewLease } = await import('./run-leader')
  if (!(await isLeader(runId, supabase))) {
    const acquired = await tryAcquireOrRenewLease(runId, supabase, { goalId })
    if (!acquired) {
      cleanupLocalExecution(runId)
      return true
    }
  }
  return false
}

/** Start run heartbeat. Only the instance that holds the leader lease may emit heartbeat or escalate. Renewal loop runs every 15s while active. */
function startRunHeartbeat(runId: string, goalId: string, userId: string): (opts?: { demoteOnly?: boolean }) => void {
  const HEARTBEAT_MS = 30000

  const interval = setInterval(async () => {
    try {
      const { isLeader, tryAcquireOrRenewLease } = await import('./run-leader')
      const supabase = await createClient()
      if (await exitUnlessLeaderOrAcquire(runId, goalId, supabase, 'heartbeat_tick')) return
      const { getRunState, wasLastEventStillWorking } = await import('./run-state')
      const { logRunObservability } = await import('./observability-run')

      if (getRunState(runId) !== 'RUNNING') return
      const last = runLastEventAt.get(runId) ?? 0
      if (Date.now() - last < HEARTBEAT_MS - 1000) return

      const { withinStrategyTimeout, getCurrentStrategy, isStepStalled, getCurrentStepId, recordStepEnded, setStepStalled } = await import('./liveness')

      const stepStalled = isStepStalled(runId)
      const strategyTimedOut = !withinStrategyTimeout(runId)

      if (stepStalled || strategyTimedOut) {
        if (await exitUnlessLeaderOrAcquire(runId, goalId, supabase, 'heartbeat_escalation')) return
        const now = Date.now()
        const lastEmitted = adjustingApproachEmittedAt.get(runId) ?? 0
        if (now - lastEmitted >= ADJUSTING_APPROACH_TTL_MS) {
          await emitEvent(runId, goalId, {
            kind: 'info',
            message: 'Adjusting approach…',
            data: { type: 'ADJUSTING_APPROACH', timestamp: new Date().toISOString() },
          }, userId)
          adjustingApproachEmittedAt.set(runId, now)
        }
        if (stepStalled) {
          const stepId = getCurrentStepId(runId)
          recordStepEnded(runId)
          setStepStalled(runId)
          await emitEvent(runId, goalId, {
            kind: 'info',
            message: 'Step timed out; switching approach.',
            data: { type: 'STEP_STALLED', step_id: stepId, stepId, reason: 'timeout' },
          }, userId)
          logRunObservability('STEP_STALLED', { goalId, runId, timestamp: new Date().toISOString(), stepId, reason: 'timeout' })
        }
        const { tryEscalateStrategy } = await import('./strategy-guard')
        const result = await tryEscalateStrategy(supabase, goalId, runId, 'timeout')
        if (result.switched && result.from != null && result.to != null) {
          await emitEvent(runId, goalId, {
            kind: 'info',
            message: 'Strategy escalation: switching approach.',
            data: { type: 'STRATEGY_SWITCH', from: result.from, to: result.to, reason: 'timeout', elapsed_ms: result.elapsed_ms },
          }, userId)
          logRunObservability('STRATEGY_SWITCH', { goalId, runId, timestamp: new Date().toISOString(), from: result.from, to: result.to, reason: 'timeout', elapsed_ms: result.elapsed_ms })
          if (result.to === 'needs_you') {
            await setNeedsYouTerminal(goalId, runId, NEEDS_YOU_INSTRUCTION, stepStalled ? 'step_stalled' : 'strategy_timeout', userId, supabase)
          }
        }
        return
      }

      if (wasLastEventStillWorking(runId)) return
      await emitEvent(runId, goalId, {
        kind: 'info',
        message: 'Still working…',
        data: { status: 'STILL_WORKING', timestamp: new Date().toISOString() },
      }, userId)
      logRunObservability('HEARTBEAT', { goalId, runId, timestamp: new Date().toISOString(), strategy: getCurrentStrategy(runId) ?? undefined })
    } catch {
      // ignore
    }
  }, HEARTBEAT_MS)

  const renewalInterval = setInterval(async () => {
    try {
      const { tryAcquireOrRenewLease, INSTANCE_ID } = await import('./run-leader')
      const supabase = await createClient()
      const renewed = await tryAcquireOrRenewLease(runId, supabase, { goalId })
      if (!renewed) {
        const { logRunObservability } = await import('./observability-run')
        logRunObservability('LEADER_DEMOTED', { goalId, runId, timestamp: new Date().toISOString(), reason: 'renew_false' })
        cleanupLocalExecution(runId)
        return
      }
      const { data: row } = await supabase.from('execution_runs').select('metadata').eq('id', runId).single()
      const meta = (row as { metadata?: { leader_lease_until?: string; leader_instance_id?: string } } | null)?.metadata ?? {}
      const until = meta.leader_lease_until
      const leaderId = meta.leader_instance_id
      if (leaderId !== INSTANCE_ID || until == null || new Date(until).getTime() <= Date.now()) {
        const { logRunObservability } = await import('./observability-run')
        logRunObservability('LEADER_DEMOTED', { goalId, runId, timestamp: new Date().toISOString(), reason: 'lease_expired' })
        cleanupLocalExecution(runId)
      }
    } catch {
      const { logRunObservability } = await import('./observability-run')
      logRunObservability('LEADER_DEMOTED', { goalId, runId, timestamp: new Date().toISOString(), reason: 'renew_failed' })
      cleanupLocalExecution(runId)
    }
  }, LEADER_RENEW_MS)

  const stop = (opts?: { demoteOnly?: boolean }) => {
    clearInterval(interval)
    clearInterval(renewalInterval)
    stopHeartbeatRegistry.delete(runId)
    adjustingApproachEmittedAt.delete(runId)
    runLastEventAt.delete(runId)
    if (!opts?.demoteOnly) {
      import('./run-state').then(({ markTerminal, cleanupRun }) => {
        markTerminal(runId)
        cleanupRun(runId)
      }).catch(() => {})
      import('./liveness').then(({ cleanupRunLiveness }) => cleanupRunLiveness(runId)).catch(() => {})
    } else {
      import('./liveness').then(({ cleanupRunLiveness, clearStrategySwitchLock }) => {
        cleanupRunLiveness(runId)
        clearStrategySwitchLock(runId)
      }).catch(() => {})
      import('./run-state').then(({ cleanupRun }) => cleanupRun(runId)).catch(() => {})
    }
  }
  stopHeartbeatRegistry.set(runId, stop)
  return stop
}

/**
 * Log beta interaction (privacy-safe, anonymized)
 */
async function logBetaInteraction(
  userId: string,
  goalId: string,
  runId: string,
  eventKind: EventKindCanonical,
  message: string
): Promise<void> {
  const supabase = await createClient()
  const anonymizedId = anonymizeUserId(userId)
  
  try {
    await supabase
      .from('beta_interactions')
      .insert({
        anonymized_user_id: anonymizedId,
        goal_id: goalId,
        run_id: runId,
        event_kind: eventKind,
        message: message.substring(0, 500), // Limit message length
        created_at: new Date().toISOString(),
      })
  } catch (error) {
    // Don't fail execution if logging fails
    console.error('Failed to log beta interaction:', error)
  }
}

/**
 * Update outcome metric
 */
export async function updateMetric(
  goalId: string,
  key: string,
  value: number
): Promise<void> {
  const supabase = await createClient()

  await supabase.rpc('update_outcome_metric', {
    p_goal_id: goalId,
    p_key: key,
    p_value: value,
  })
}

/**
 * Increment outcome metric
 */
export async function incrementMetric(
  goalId: string,
  key: string,
  amount: number = 1
): Promise<void> {
  const supabase = await createClient()

  // Get current value
  const { data: current } = await supabase
    .from('outcome_metrics')
    .select('value')
    .eq('goal_id', goalId)
    .eq('key', key)
    .single()

  const newValue = (current?.value || 0) + amount

  await updateMetric(goalId, key, newValue)
}

/**
 * Execute goal pipeline - UNIFIED FLOW
 * All goals (fixed and custom) go through the same pipeline:
 * 1. Generate execution plan
 * 2. Execute plan steps
 * 3. Handle integrations and simulations
 */
async function executeGoalPipeline(
  goalId: string,
  runId: string,
  goalType: GoalType,
  input: GoalInput,
  intentText: string,
  constraints: ExecutionConstraints,
  userId: string,
  supabase: any,
  resumePlan?: PlanStepCanonical[]
): Promise<void> {
  const { tryAcquireOrRenewLease } = await import('./run-leader')
  await tryAcquireOrRenewLease(runId, supabase, { goalId })

  const stopHeartbeat = startRunHeartbeat(runId, goalId, userId)
  try {
  // Track start time for telemetry
  const startTime = new Date()

  const { registerRunLiveness } = await import('./liveness')
  registerRunLiveness(runId, goalId)
  const { logRunObservability } = await import('./observability-run')
  logRunObservability('STRATEGY_STARTED', { goalId, runId, timestamp: new Date().toISOString(), strategy: 'native' })
  await emitEvent(runId, goalId, {
    kind: 'info',
    message: 'Starting...',
    data: { goalType, timestamp: new Date().toISOString(), strategy: 'native' },
  }, userId)
  const { data: _runMeta } = await supabase.from('execution_runs').select('metadata').eq('id', runId).single()
  const _prevMeta = (_runMeta as any)?.metadata || {}
  await supabase.from('execution_runs').update({
    metadata: { ..._prevMeta, currentStrategy: 'native', strategyStartedAt: new Date().toISOString() },
  }).eq('id', runId)

  const { getRunSelectedAction } = await import('./run-metadata')
  const selectedActionFromRun = getRunSelectedAction(_prevMeta)
  if (selectedActionFromRun?.kind === 'clarify') {
    const { buildUserInputRequestedData } = await import('./pause-reasons')
    const question = selectedActionFromRun.question || 'What would you like me to do?'
    await emitEvent(runId, goalId, {
      kind: 'user_input_requested',
      message: question,
      data: buildUserInputRequestedData({
        reason: 'clarify',
        message: question,
        nextStep: 'Reply with what you want me to do, or pick a suggested option.',
        instructions: [question],
        runId,
        goalId,
      }),
    }, userId)
    return
  }

  // Launch Monetization: server-side execution gate. Block before any step runs.
  const { checkExecutionAllowed } = await import('@/lib/billing/execution-gate')
  const gate = await checkExecutionAllowed(userId, selectedActionFromRun)
  if (!gate.allowed) {
    const reason = gate.billingUnavailable ? 'BILLING_UNAVAILABLE' : 'CONFIRMATION'
    const message = gate.reason ?? (gate.billingUnavailable ? 'Billing temporarily unavailable. Try again shortly.' : "You've hit your limit. Upgrade to continue.")
    await emitEvent(runId, goalId, {
      kind: 'upgrade_required',
      message,
      data: {
        reason,
        upgradeRequired: !gate.billingUnavailable,
        billingUnavailable: gate.billingUnavailable,
        action: gate.billingUnavailable ? 'retry' : 'upgrade_plan',
        suggestedNextAction: gate.suggestedNextAction,
        connectorId: gate.connectorId,
      },
    }, userId)
    await setNeedsYouTerminal(goalId, runId, message, reason, userId, supabase)
    return
  }

  const { checkIntentPlanAlignment, buildExecutionPreviewSummary } = await import('./task-alignment')
  let plan: ExecutionPlanCanonical
  let alignment: Awaited<ReturnType<typeof checkIntentPlanAlignment>>
  let intentMode: IntentMode = 'EXECUTE'
  let routerOutput: RouterOutput | null = null
  let executionPaused = false
  let intentForPlanner = intentText

  if (resumePlan && resumePlan.length > 0) {
    plan = { steps: resumePlan }
    // Intent–plan lock on resume: ensure stored plan still matches goal intent
    const { assertIntentPlanLock } = await import('./intent-plan-lock')
    const intentReceiptResume = { domain: undefined as string | undefined, parsedGoal: intentText }
    const lockResultResume = assertIntentPlanLock(intentReceiptResume, plan)
    if (!lockResultResume.ok) {
      alignment = lockResultResume.alignment
      await supabase.from('goals').update({ status: 'paused' }).eq('id', goalId)
      await emitEvent(runId, goalId, {
        kind: 'execution_paused',
        message: lockResultResume.alignment.suggestion ?? 'Plan does not match your request. Please clarify or replan.',
        data: {
          reasonCode: lockResultResume.reasonCode,
          suggestion: lockResultResume.alignment.suggestion,
          firstStepSummary: lockResultResume.alignment.firstStepSummary,
          alignmentFailed: true,
          resume: true,
        },
      }, userId)
      await emitEvent(runId, goalId, {
        kind: 'plan_mismatch',
        message: lockResultResume.alignment.suggestion ?? 'Plan does not match your request.',
        data: {
          reasonCode: lockResultResume.reasonCode,
          suggestion: lockResultResume.alignment.suggestion,
          firstStepSummary: lockResultResume.alignment.firstStepSummary,
          intentText,
          intentReceiptSummary: intentText.slice(0, 120),
          options: lockResultResume.options.map((o) => ({ id: o.id, title: o.label, summary: o.intentText, intentText: o.intentText })),
          resume: true,
        },
      }, userId)
      executionPaused = true
    } else {
      alignment = { aligned: true }
      await emitEvent(runId, goalId, {
        kind: 'info',
        message: 'Resuming execution...',
        data: { resume: true, browser_resumed: true },
      }, userId)
    }
  } else {
  // Step 1: Emit intent received immediately (within 1 second)
  await emitEvent(runId, goalId, {
    kind: 'intent_received',
    message: `Got it. I'll handle: ${intentText.substring(0, 100)}${intentText.length > 100 ? '...' : ''}`,
    data: { intentText, goalType },
  }, userId)

  // PHASE 1: ROUTER 2.0 - Multi-Dimensional Intent Routing
  // Route intent across MODE, DOMAIN, and ACTIONABILITY BEFORE planning
  let routerOutput: RouterOutput | null = null
  let intentMode: IntentMode = 'EXECUTE' // Default for fixed goals
  
  const requestId = `${goalId}-${runId}-${Date.now()}`
  
  // PHASE 1: ROUTING TRACE - Instrument message flow
  logRoutingTrace({
    requestId,
    userMessage: intentText,
  })
  
  // Only route intent for custom goals (fixed goals are always EXECUTE)
  if (goalType === 'CUSTOM_EXECUTION') {
    await emitEvent(runId, goalId, {
      kind: 'info',
      message: 'Understanding what you need...',
    }, userId)
    
    routerOutput = await routeIntent(intentText, userId, runId)
    intentMode = routerOutput.mode

    await emitEvent(runId, goalId, {
      kind: 'intent_receipt',
      message: `I understood: ${intentText.substring(0, 80)}${intentText.length > 80 ? '…' : ''}`,
      data: {
        intentText,
        parsedGoal: intentText.substring(0, 200),
        domain: routerOutput.domain,
        executionMode: intentMode,
        confidence: routerOutput.confidence?.mode ?? routerOutput.confidence,
      },
    }, userId)
    
    // PHASE 1: ROUTING TRACE - Log router output
    logRoutingTrace({
      requestId,
      userMessage: intentText,
      routerOutput: {
        mode: routerOutput.mode,
        domain: routerOutput.domain,
        actionability: routerOutput.actionability,
        confidence: routerOutput.confidence,
        requiresClarification: routerOutput.requiresClarification,
      },
    })

    // Prefer selectedAction from run metadata (set by conversation stream) so planner never sees raw message
    const selectedActionForPlan = selectedActionFromRun ?? (routerOutput as any).selectedAction
    if (selectedActionForPlan) {
      const { buildPlanFromAction } = await import('./action-to-plan')
      const directive = buildPlanFromAction(selectedActionForPlan, { parsedGoal: intentText, domain: routerOutput?.domain })
      if (directive) intentForPlanner = directive.intentForPlanner
    }
    
    // Store router output in run metadata (already done in routeIntent, but ensure it's there)
    await supabase
      .from('execution_runs')
      .update({
        metadata: { 
          intentMode, 
          routerOutput,
          // Keep backward compatibility
          intentClassification: {
            mode: intentMode,
            confidence: routerOutput.confidence.mode,
            reasoning: routerOutput.reasoning.mode,
          },
        },
      })
      .eq('id', runId)
    
    // If requires clarification, ask with options and stop
    if (routerOutput.requiresClarification && routerOutput.clarificationQuestion) {
      await emitEvent(runId, goalId, {
        kind: 'user_input_requested',
        message: routerOutput.clarificationQuestion,
        data: {
          intentMode,
          domain: routerOutput.domain,
          actionability: routerOutput.actionability,
          confidence: routerOutput.confidence,
          reasoning: routerOutput.reasoning,
          clarificationOptions: routerOutput.clarificationOptions,
          fallbackPlan: routerOutput.fallbackPlan,
        },
      }, userId)
      
      // Update goal status to paused
      await supabase
        .from('goals')
        .update({ status: 'paused' })
        .eq('id', goalId)
      
      logRoutingTrace({
        requestId,
        userMessage: intentText,
        routerOutput: {
          mode: routerOutput.mode,
          domain: routerOutput.domain,
          actionability: routerOutput.actionability,
          confidence: routerOutput.confidence,
          requiresClarification: routerOutput.requiresClarification,
        },
        selectedHandler: 'unknown',
        errors: ['Clarification required'],
      })
      
      return // Stop execution, wait for clarification
    }
    
    // PHASE 2: HARD MODE HANDLERS - Strict mode separation
    // If THINK mode, use handleThink and return early (NO planning, NO execution)
    if (intentMode === 'THINK') {
      logRoutingTrace({
        requestId,
        userMessage: intentText,
        routerOutput: {
          mode: routerOutput.mode,
          domain: routerOutput.domain,
          actionability: routerOutput.actionability,
          confidence: routerOutput.confidence,
          requiresClarification: routerOutput.requiresClarification,
        },
        selectedHandler: 'think',
      })
      
      await handleThink(runId, goalId, intentText, routerOutput, userId, supabase)
      return // CRITICAL: Return early, do NOT continue to planning/execution
    }
    
    // If PREPARE mode, use handlePrepare and return early (NO execution)
    if (intentMode === 'PREPARE') {
      logRoutingTrace({
        requestId,
        userMessage: intentText,
        routerOutput: {
          mode: routerOutput.mode,
          domain: routerOutput.domain,
          actionability: routerOutput.actionability,
          confidence: routerOutput.confidence,
          requiresClarification: routerOutput.requiresClarification,
        },
        selectedHandler: 'prepare',
      })
      
      await handlePrepare(runId, goalId, intentText, routerOutput, userId, supabase)
      return // CRITICAL: Return early, do NOT continue to execution
    }
    
    // Only EXECUTE mode continues to planning and execution
    if (intentMode === 'EXECUTE') {
      logRoutingTrace({
        requestId,
        userMessage: intentText,
        routerOutput: {
          mode: routerOutput.mode,
          domain: routerOutput.domain,
          actionability: routerOutput.actionability,
          confidence: routerOutput.confidence,
          requiresClarification: routerOutput.requiresClarification,
        },
        selectedHandler: 'execute',
      })
    }
  }

  // PHASE 2: Only EXECUTE mode reaches here (THINK/PREPARE returned early)
  // Step 2: Generate execution plan (ONLY for EXECUTE mode)
  await emitEvent(runId, goalId, {
    kind: 'action',
    message: 'Creating a plan...',
  }, userId)

  logRoutingTrace({
    requestId,
    userMessage: intentText,
    routerOutput: routerOutput ? {
      mode: routerOutput.mode,
      domain: routerOutput.domain,
      actionability: routerOutput.actionability,
      confidence: routerOutput.confidence,
      requiresClarification: routerOutput.requiresClarification,
    } : undefined,
    selectedHandler: 'execute',
    pipelineChosen: 'executeGoalPipeline',
  })

  plan = await generateExecutionPlan(intentForPlanner, goalType, constraints, userId, intentMode, routerOutput)
  
  logRoutingTrace({
    requestId,
    userMessage: intentText,
    planGenerated: true,
  })

  // Store plan in run metadata
  await supabase
    .from('execution_runs')
    .update({
      execution_plan: plan.steps,
    })
    .eq('id', runId)

  await emitEvent(runId, goalId, {
    kind: 'plan_generated',
    message: `I've created a plan with ${plan.steps.length} steps. Starting now.`,
    data: {
      stepCount: plan.steps.length,
      simulationCount: plan.simulationCount,
      requiredIntegrations: plan.requiredIntegrations,
    },
  }, userId)

  // Record responsibilities delegated for telemetry
  const { recordResponsibilitiesDelegated } = await import('./beta-telemetry')
  await recordResponsibilitiesDelegated(userId, goalId, runId)

  // PHASE 1: Emit plan_step_created events for each step
  for (const step of plan.steps) {
    await emitEvent(runId, goalId, {
      kind: 'plan_step_created',
      message: `Step ${step.id}: ${step.title || step.description || 'Untitled step'}`,
      data: {
        step_id: step.id,
        stepId: step.id,
        description: step.description || step.title,
        kind: step.kind,
        risk: step.risk,
        requiresApproval: step.requiresApproval,
        integration: step.integration,
        action: step.action,
        dependencies: step.dependencies,
      },
    }, userId)
  }

  // Note: Deliverables are now generated as execution receipts after steps complete
  // See generateExecutionReceipts() called at the end of execution

  // PHASE 1: Intent→Plan lock (HARD GATE) — do not execute any step if mismatch
  const { assertIntentPlanLock } = await import('./intent-plan-lock')
  const intentReceipt = { domain: routerOutput?.domain, parsedGoal: intentText }
  const lockResult = assertIntentPlanLock(intentReceipt, plan)
  if (!lockResult.ok) {
    alignment = lockResult.alignment
    await supabase.from('goals').update({ status: 'paused' }).eq('id', goalId)
    await emitEvent(runId, goalId, {
      kind: 'execution_paused',
      message: lockResult.alignment.suggestion ?? 'Plan does not match your request. Please clarify or replan.',
      data: {
        reasonCode: lockResult.reasonCode,
        suggestion: lockResult.alignment.suggestion,
        firstStepSummary: lockResult.alignment.firstStepSummary,
        alignmentFailed: true,
      },
    }, userId)
    await emitEvent(runId, goalId, {
      kind: 'plan_mismatch',
      message: lockResult.alignment.suggestion ?? 'Plan does not match your request.',
      data: {
        reasonCode: lockResult.reasonCode,
        suggestion: lockResult.alignment.suggestion,
        firstStepSummary: lockResult.alignment.firstStepSummary,
        intentText,
        intentReceiptSummary: intentReceipt.parsedGoal?.slice(0, 120),
        options: lockResult.options.map((o) => ({ id: o.id, title: o.label, summary: o.intentText, intentText: o.intentText })),
      },
    }, userId)
    executionPaused = true
  } else {
    alignment = { aligned: true }
  }
  }

  // Step 2: Execute plan steps (EXECUTE-FIRST)
  const executedSteps = new Set<string>()

  // PHASE 2: HARD EXECUTION LOCK
  const executionAllowed = intentMode === 'EXECUTE' || goalType !== 'CUSTOM_EXECUTION'
  const { isRunTimedOut, getCurrentStrategy, isStrategyTimedOut, recordStepStarted, recordStepEnded, isStepStalledFlag, clearStepStalledFlag } = await import('./liveness')

  if (alignment.aligned) {
  for (const step of plan.steps) {
    if (await exitUnlessLeader(runId, goalId, supabase, 'step_start')) return
    // Check if global kill switch is active (goal paused)
    const { data: currentGoal } = await supabase
      .from('goals')
      .select('status')
      .eq('id', goalId)
      .single()
    
    if (currentGoal?.status === 'paused') {
      await emitEvent(runId, goalId, {
        kind: 'execution_paused',
        message: 'Execution paused by user',
        data: { reason: 'user_paused', step_id: step.id, stepId: step.id },
      }, userId)
      break // Stop execution
    }

    if (isRunTimedOut(runId)) {
      if (await exitUnlessLeader(runId, goalId, supabase, 'run_timeout')) return
      const elapsed = (await import('./liveness')).getRunElapsedMs(runId) ?? 0
      logRunObservability('RUN_TIMEOUT_ESCALATION', { goalId, runId, timestamp: new Date().toISOString(), reason: 'exceeded safe runtime', elapsed_ms: elapsed })
      await setNeedsYouTerminal(goalId, runId, NEEDS_YOU_INSTRUCTION, 'exceeded safe runtime', userId, supabase)
      executionPaused = true
      break
    }
    if (getCurrentStrategy(runId) === 'needs_you') {
      executionPaused = true
      break
    }
    if (isStrategyTimedOut(runId)) {
      if (await exitUnlessLeader(runId, goalId, supabase, 'strategy_timeout')) return
      const { tryEscalateStrategy } = await import('./strategy-guard')
      const result = await tryEscalateStrategy(supabase, goalId, runId, 'timeout')
      if (result.switched && result.from != null && result.to != null) {
        await emitEvent(runId, goalId, {
          kind: 'info',
          message: 'Strategy escalation: switching approach.',
          data: { type: 'STRATEGY_SWITCH', from: result.from, to: result.to, reason: 'timeout', elapsed_ms: result.elapsed_ms },
        }, userId)
        logRunObservability('STRATEGY_SWITCH', { goalId, runId, timestamp: new Date().toISOString(), from: result.from, to: result.to, reason: 'timeout', elapsed_ms: result.elapsed_ms })
        if (result.to === 'needs_you') {
          await setNeedsYouTerminal(goalId, runId, NEEDS_YOU_INSTRUCTION, 'strategy_timeout', userId, supabase)
          executionPaused = true
          break
        }
      }
    }
    
    // HARD EXECUTION LOCK: Block real execution if intent mode is not EXECUTE
    // Canonical steps: 'external_action' kind means real execution
    const stepCapabilityId = step.action?.type || ''
    const hasRealExecutionCapability = stepCapabilityId && (
      stepCapabilityId.includes('email.send') || 
      stepCapabilityId.includes('browser.submit') || 
      stepCapabilityId.includes('browser.fillForm') ||
      stepCapabilityId.includes('calendar.create') ||
      stepCapabilityId.includes('messaging.send') ||
      stepCapabilityId.includes('sms.send')
    )
    
    if (!executionAllowed && hasRealExecutionCapability && step.kind === 'external_action') {
      // Block execution and explain
      // Create a minimal RouterOutput for the blocked message
      const blockedRouterOutput: RouterOutput = {
        mode: (intentMode || 'THINK') as IntentMode,
        domain: 'other',
        actionability: 'pure_content',
        confidence: { mode: 1, domain: 1, actionability: 1 },
        reasoning: { mode: '', domain: '', actionability: '' },
        requiresClarification: false,
      }
      const blockedMessage = getExecutionBlockedMessage(blockedRouterOutput)
      await emitEvent(runId, goalId, {
        kind: 'execution_paused',
        message: blockedMessage,
        data: {
          step_id: step.id,
          stepId: step.id,
          intentMode,
          blocked: true,
          reason: 'Intent mode does not allow execution',
        },
      }, userId)
      
      // Note: Canonical steps are immutable - execution mode is determined by step.kind
      // For blocking, we skip the step instead of mutating it
      continue
    }

    // Check dependencies
    const dependenciesMet = step.dependencies?.every(dep => executedSteps.has(dep)) ?? true
    
    if (!dependenciesMet) {
      await emitEvent(runId, goalId, {
        kind: 'warning',
        message: `Skipping step ${step.id}: dependencies not met`,
        data: { step_id: step.id, stepId: step.id, dependencies: step.dependencies },
      }, userId)
      continue
    }

    // PHASE 2: Check if step can resume from checkpoint
    const { resumeFromCheckpoint, saveCheckpoint } = await import('./execution-checkpoint')
    const checkpointResume = await resumeFromCheckpoint(runId, step.id)
    
    if (checkpointResume.canResume) {
      if (checkpointResume.stepState === 'completed') {
        executedSteps.add(step.id)
        await emitEvent(runId, goalId, {
          kind: 'info',
          message: `Step ${step.id} already completed (resumed from checkpoint)`,
          data: { step_id: step.id, stepId: step.id, reason: 'checkpoint_resume', result: checkpointResume.stepResult },
        }, userId)
      }
      // assisted/delegated: skip step but do NOT add to executedSteps (not executed)
      if (checkpointResume.stepState === 'assisted' || checkpointResume.stepState === 'delegated') {
        await emitEvent(runId, goalId, {
          kind: 'info',
          message: `Step ${step.id} was assisted/delegated (resumed from checkpoint); not counted as executed.`,
          data: { step_id: step.id, stepId: step.id, reason: 'checkpoint_resume', notExecutedAutomatically: true },
        }, userId)
      }
      const state = checkpointResume.stepState
      if (state != null && (state === 'completed' || state === 'assisted' || state === 'delegated')) {
        continue
      }
    }

    // Idempotency: skip only if step already COMPLETED (plan_step_completed). O(1) index-supported; do not treat simulated as completion.
    const { data: existingCompleted } = await supabase
      .from('execution_events')
      .select('id')
      .eq('run_id', runId)
      .eq('kind', 'plan_step_completed')
      .eq('step_id', step.id)
      .limit(1)
      .maybeSingle()
    if (existingCompleted != null) {
      executedSteps.add(step.id)
      await emitEvent(runId, goalId, {
        kind: 'STEP_SKIPPED_IDEMPOTENT',
        message: `Step ${step.id} already completed; skipping to avoid duplicate side effects.`,
        data: { step_id: step.id, reason: 'idempotent_skip' },
      }, userId)
      continue
    }

    await emitEvent(runId, goalId, {
      kind: 'plan_step_started',
      message: step.title || step.description || 'Untitled step',
      data: { step_id: step.id, stepId: step.id, kind: step.kind, action: step.action },
    }, userId)
    recordStepStarted(runId, step.id)

    // PHASE 2: Save checkpoint for step start
    await saveCheckpoint(runId, goalId, step.id, 'in_progress')

    // Connector readiness (JIT): if step requires a connector, check health; if not ready, pause with authentication CTA
    const { stepActionTypeToHealthAction, canPerformAction } = await import('@/lib/connectors/health-contract')
    const healthAction = stepActionTypeToHealthAction(step.action?.type || '')
    if (healthAction) {
      const connectorCheck = await canPerformAction(userId, healthAction)
      if (!connectorCheck.allowed) {
        const reasonCode = connectorCheck.status === 'expired' ? 'TOKEN_EXPIRED' : connectorCheck.status === 'missing_scopes' ? 'MISSING_SCOPE' : 'NOT_CONNECTED'
        const message = connectorCheck.suggestedNextAction
          ? `To complete this step I need access. ${connectorCheck.suggestedNextAction}.`
          : `Connect ${connectorCheck.connectorId || 'the required service'} to continue.`
        await emitEvent(runId, goalId, {
          kind: 'execution_paused',
          message,
          data: {
            step_id: step.id,
            stepId: step.id,
            reason: 'authentication',
            reasonCode,
            suggestedNextAction: connectorCheck.suggestedNextAction ?? `Connect ${connectorCheck.connectorId ?? 'service'}`,
            connectorId: connectorCheck.connectorId,
            action: 'connect_connector',
            resumableRunId: runId,
          },
        }, userId)
        await supabase.from('goals').update({ status: 'paused' }).eq('id', goalId)
        await supabase
          .from('execution_runs')
          .update({ metadata: { pausedAt: new Date().toISOString(), pausedStep: step.id } })
          .eq('id', runId)
        const { oauthProviderForConnector } = await import('@/lib/connectors/oauth-redirect')
        const oauthProvider = oauthProviderForConnector(connectorCheck.connectorId)
        if (oauthProvider) {
          await supabase.from('run_waits').insert({
            run_id: runId,
            user_id: userId,
            wait_reason: 'AUTHENTICATION',
            connector_id: oauthProvider,
          })
        }
        executionPaused = true
        break
      }
    }

    // Execution preview: "I'm about to do X" for first step when executing (for UI / approval)
    if (step === plan.steps[0] && executionAllowed) {
      const previewSummary = buildExecutionPreviewSummary(step)
      await emitEvent(runId, goalId, {
        kind: 'execution_preview',
        message: previewSummary,
        data: { step_id: step.id, stepId: step.id, summary: previewSummary },
      }, userId)
    }

    // Determine execution mode using policy (EXECUTE-FIRST)
    // Extract capability from canonical step (OPEN_WORLD when step is description-only so policy can require approval in Assist mode)
    const capabilitiesForStep = step.action?.type
      ? [step.action.type]
      : (step.description || step.title ? ['OPEN_WORLD'] : [])
    const primaryCapability = capabilitiesForStep[0] || step.action?.type || 'content.generate'
    
    // Map canonical risk to policy riskLevel
    let policyRiskLevel: 'safe' | 'sensitive' | 'forbidden' = 'safe'
    if (step.risk === 'high' || step.risk === 'critical') {
      policyRiskLevel = 'sensitive'
    } else if (step.risk === 'medium') {
      policyRiskLevel = 'safe' // Medium risk is still safe for auto-execution
    }
    
    // Determine if step is irreversible
    // Canonical steps: 'external_action' kind means real execution
    const stepActionType = step.action?.type || ''
    const isIrreversible = stepActionType.includes('browser.submit') || 
                          stepActionType.includes('email.send') ||
                          step.requiresApproval
    
    const policyContext: PolicyExecutionContext = {
      goalId,
      runId,
      userId,
      stepId: step.id,
      capability: primaryCapability,
      riskLevel: policyRiskLevel,
      isIrreversible,
    }

    const policyDecision = await determineExecutionMode(policyContext)
    
    // Log policy decision to audit
    const { logExecutionAction } = await import('./audit')
    await logExecutionAction({
      goalId,
      runId,
      userId,
      actionType: 'policy_decision',
      capability: primaryCapability,
      decision: policyDecision.mode,
      params: { 
        stepId: step.id,
        riskLevel: policyContext.riskLevel || 'safe',
        reason: policyDecision.reason,
      },
      riskLevel: (policyContext.riskLevel === 'forbidden' ? 'forbidden' : 
                 policyContext.riskLevel === 'sensitive' ? 'sensitive' : 'safe') as any,
    })

    // If execution should be paused, pause the goal
    if (shouldPauseExecution(policyDecision)) {
      executionPaused = true
      
      const userAction = getUserActionCTA(policyDecision)
      
      // Track time to first hesitation for telemetry
      const { trackTimeToFirstHesitation } = await import('./beta-telemetry')
      await trackTimeToFirstHesitation(userId, goalId, runId, startTime, 'approval')
      
      // Emit upgrade_required event if cap exceeded
      if (policyDecision.upgradeRequired) {
        await emitEvent(runId, goalId, {
          kind: 'upgrade_required',
          message: `Upgrade required: ${policyDecision.reason}`,
          data: {
            step_id: step.id,
            stepId: step.id,
            reason: policyDecision.reason,
            planTier: policyDecision.planTier,
            capExceeded: policyDecision.capExceeded,
            userActionRequired: userAction,
            action: 'upgrade_plan',
          },
        }, userId)
        
        // Also emit rate_limited event for logging
        await emitEvent(runId, goalId, {
          kind: 'rate_limited',
          message: `Rate limit reached: ${policyDecision.capExceeded?.type} (${policyDecision.capExceeded?.current}/${policyDecision.capExceeded?.limit})`,
          data: {
            step_id: step.id,
            type: policyDecision.capExceeded?.type,
            current: policyDecision.capExceeded?.current,
            limit: policyDecision.capExceeded?.limit,
            planTier: policyDecision.planTier,
          },
        }, userId)
      } else {
        await emitEvent(runId, goalId, {
          kind: 'execution_paused',
          message: userAction || `I paused. I need your help to continue.`,
          data: {
            step_id: step.id,
            stepId: step.id,
            reason: policyDecision.reason,
            requiredIntegration: policyDecision.requiredIntegration,
            userActionRequired: userAction,
            action: policyDecision.requiredIntegration ? `connect_${policyDecision.requiredIntegration}` : 'approve_step',
          },
        }, userId)
      }

      // Pause the goal
      await supabase
        .from('goals')
        .update({ status: 'paused' })
        .eq('id', goalId)

      await supabase
        .from('execution_runs')
        .update({ metadata: { pausedAt: new Date().toISOString(), pausedStep: step.id } })
        .eq('id', runId)

      // Stop execution - user must unblock
      break
    }

    // Execute step based on policy decision
    const executionContext: CapabilityExecutionContext = {
      goalId,
      runId,
      userId,
      stepId: step.id,
      ...input,
    }

    let stepCompleted = false
    let stepSimulated = false

    // Execute each required capability (or OPEN_WORLD when step has description only)
    const capabilities = step.action?.type
      ? [step.action.type]
      : (step.description || step.title ? ['OPEN_WORLD'] : [])
    for (const capability of capabilities) {
      try {
        // OPEN_WORLD: resolve via CRE; run native if resolved, else simulate/assisted
        if (capability === 'OPEN_WORLD') {
          const taskDescription = step.description || step.title || (step.action?.payload as { actionDescription?: string } | undefined)?.actionDescription || 'Complete step'
          const { resolveCapability } = await import('./capability-resolution')
          const resolution = await resolveCapability(taskDescription, userId)
          if (resolution.method === 'native' && resolution.capability) {
            const res = await executeCapability(resolution.capability as any, executionContext, { ...input, intentText: taskDescription })
            if (res.success) {
              const capId = resolution.capability as string
              const { requiresProof, validateProof, generateProofAnchor } = await import('./proof-requirement')
              const { saveCheckpoint } = await import('./execution-checkpoint')
              if (requiresProof(capId)) {
                const proofValidation = validateProof(capId, res.result)
                if (!proofValidation.valid) {
                  await emitEvent(runId, goalId, {
                    kind: 'user_input_requested',
                    message: `Execution completed but proof is missing: ${(proofValidation.missing || []).join(', ')}`,
                    data: { step_id: step.id, stepId: step.id, missingProof: proofValidation.missing, notExecutedAutomatically: false },
                  }, userId)
                  await saveCheckpoint(runId, goalId, step.id, 'paused', res.result, undefined, 'Proof required but not provided')
                  // Do NOT set stepCompleted — wait for proof
                } else {
                  const proofAnchor = generateProofAnchor(capId, res.result)
                  stepCompleted = true
                  await saveCheckpoint(runId, goalId, step.id, 'completed', res.result, proofAnchor ? [proofAnchor] : undefined)
                }
              } else {
                stepCompleted = true
                await saveCheckpoint(runId, goalId, step.id, 'completed', res.result)
              }
            }
          } else if (resolution.method === 'browser') {
            // Action selector: browser operator must only run when user chose automate_browser
            if (selectedActionFromRun != null && selectedActionFromRun.kind !== 'automate_browser') {
              await emitEvent(runId, goalId, {
                kind: 'user_input_requested',
                message: 'This step would use browser automation, but your request was not for browser actions. Describe a specific browser task (e.g. "apply to this job", "fill the form") to enable it.',
                data: { step_id: step.id, stepId: step.id, reasonCode: 'BROWSER_NOT_SELECTED', instructions: ['Ask for a browser task to run this step.'] },
              }, userId)
              break
            }
            // Step contract: emit before execution; check preconditions to avoid drift
            const { buildStepContract, checkPreconditions } = await import('./step-contracts')
            const executionModeForContract = policyDecision.mode === 'execute' ? 'execute' : 'assist'
            const contract = buildStepContract(step, resolution, executionModeForContract)
            await emitEvent(runId, goalId, {
              kind: 'step_contract',
              message: contract.title,
              data: {
                step_id: step.id,
                stepId: step.id,
                contract: {
                  id: contract.id,
                  title: contract.title,
                  type: contract.type,
                  preconditions: contract.preconditions,
                  requiredProof: contract.requiredProof,
                  successCriteria: contract.successCriteria,
                  failureRecovery: contract.failureRecovery,
                },
              },
            }, userId)
            const { addBreadcrumb } = await import('@/lib/utils/sentry-integration')
            addBreadcrumb('step_contract emitted', 'execution', 'info', { runId, goalId, stepId: step.id, type: contract.type, preconditions: contract.preconditions.length })
            const { getPageIntrospection } = await import('@/lib/browser/plan/page-introspection')
            const introResult = await getPageIntrospection({ userId, runId: undefined })
            const missing = checkPreconditions(contract, {
              pairedBrowser: introResult.paired,
              hasIntrospection: !!introResult.introspection,
            })
            if (missing.length > 0) {
              await emitEvent(runId, goalId, {
                kind: 'user_input_requested',
                message: contract.failureRecovery,
                data: {
                  step_id: step.id,
                  stepId: step.id,
                  reasonCode: 'MISSING_PRECONDITION',
                  missingPreconditions: missing,
                  instructions: [contract.failureRecovery],
                },
              }, userId)
              const { saveCheckpoint } = await import('./execution-checkpoint')
              await saveCheckpoint(runId, goalId, step.id, 'paused', { method: 'browser', missingPreconditions: missing }, undefined, 'MISSING_PRECONDITION')
              await supabase.from('goals').update({ status: 'paused' }).eq('id', goalId)
              await supabase.from('execution_runs').update({
                metadata: {
                  pausedAt: new Date().toISOString(),
                  pausedStep: step.id,
                  reasonCode: 'MISSING_PRECONDITION',
                  missingPreconditions: missing,
                },
              }).eq('id', runId)
              executionPaused = true
              break
            }
            // OPEN_WORLD browser: first-class execution with proof; NEVER completed without proof; NEEDS_YOU on CAPTCHA/2FA
            const { runOpenWorldBrowser } = await import('./open-world-browser-run')
            const { saveCheckpoint } = await import('./execution-checkpoint')
            const browserResult = await runOpenWorldBrowser({
              goalId,
              runId,
              stepId: step.id,
              userId,
              taskDescription,
              emitEvent: (r, g, ev, u) => emitEvent(r, g, ev as ExecutionEvent, u ?? userId),
            })
            if (browserResult.success && browserResult.proofAnchors?.length) {
              stepCompleted = true
              await saveCheckpoint(runId, goalId, step.id, 'completed', { method: 'browser', proof: browserResult.proofAnchors }, browserResult.proofAnchors)
            } else if (browserResult.needsYou) {
              await saveCheckpoint(runId, goalId, step.id, 'paused', {
                method: 'browser',
                browserTaskId: browserResult.taskId,
                reason: browserResult.reason,
                instructions: browserResult.instructions,
              }, undefined, 'Needs you')
              await supabase.from('goals').update({ status: 'paused' }).eq('id', goalId)
              await supabase.from('execution_runs').update({
                metadata: {
                  pausedAt: new Date().toISOString(),
                  pausedStep: step.id,
                  browserTaskId: browserResult.taskId,
                },
              }).eq('id', runId)
              executionPaused = true
              break
            } else {
              await emitEvent(runId, goalId, {
                kind: 'warning',
                message: browserResult.error || 'Browser execution could not complete.',
                data: { step_id: step.id, stepId: step.id, taskId: browserResult.taskId },
              }, userId)
              await saveCheckpoint(runId, goalId, step.id, 'failed', undefined, undefined, browserResult.error)
            }
          } else {
            // Only NATIVE and BROWSER may mark step executed. ASSISTED/DELEGATED/COGNITIVE = not executed.
            const stepState = resolution.method === 'delegated' ? 'delegated' : 'assisted'
            const { saveCheckpoint } = await import('./execution-checkpoint')
            await saveCheckpoint(runId, goalId, step.id, stepState, { method: resolution.method, instructions: resolution.instructions, notExecutedAutomatically: true })
            await emitEvent(runId, goalId, {
              kind: 'info',
              message: 'Not executed automatically. Next steps for you:',
              data: {
                step_id: step.id,
                stepId: step.id,
                notExecutedAutomatically: true,
                method: resolution.method,
                instructions: resolution.instructions,
                label: 'Assisted',
              },
            }, userId)
            // Do NOT set stepCompleted or stepSimulated — step is not counted as executed
          }
          continue
        }

        if (policyDecision.mode === 'execute') {
          // EXECUTION GOVERNOR: Single source of truth for real-world action
          const { evaluateExecutionRequest, ExecutionBlockedByGovernor, isSideEffectCapability } = await import('./execution-governor')
          
          // Only check Governor for side-effect capabilities
          if (isSideEffectCapability(capability)) {
            // Convert router output to canonical format
            const { toCanonicalRouterOutput } = await import('./types/adapters')
            const canonicalRouterOutput = routerOutput 
              ? toCanonicalRouterOutput(routerOutput)
              : toCanonicalRouterOutput({
                  mode: 'EXECUTE',
                  domain: 'other',
                  confidence: { score: 1, reasons: [] },
                  reasoning: { short: 'Fixed goal execution' },
                })

            // Build execution context
            const execCtx = {
              intentText,
              routerOutput: canonicalRouterOutput,
              capability,
              inputs: {
                ...input,
                stepId: step.id,
              },
              goalId,
              runId,
              userId,
            }

            // Evaluate with Governor
            const evaluation = await evaluateExecutionRequest(execCtx)

            if (!evaluation.allowExecution) {
              // Execution blocked by Governor - convert to calm response
              if (evaluation.canonicalActionType === 'WRITE' || evaluation.canonicalActionType === 'RESEARCH' || evaluation.canonicalActionType === 'PLAN') {
                // Fall back to THINK mode - produce content immediately
                // Convert to RouterOutput format for handleThink
                const thinkRouterOutput: RouterOutput = {
                  mode: 'THINK',
                  domain: canonicalRouterOutput.domain as any,
                  actionability: 'pure_content',
                  confidence: { mode: 1, domain: 1, actionability: 1 },
                  reasoning: { mode: 'Content request', domain: '', actionability: '' },
                  requiresClarification: false,
                }
                await handleThink(runId, goalId, intentText, thinkRouterOutput, userId, supabase)
                return // Exit early, content produced
              }

              // Missing inputs - emit clarification with user-friendly message
              if (evaluation.requiredInputsMissing.length > 0) {
                // PHASE A3: Generate user-friendly clarification
                const { generateExecutionError, generateClarificationQuestion } = await import('./execution-error-handler')
                const errorInfo = await generateExecutionError(
                  { message: `Missing required inputs: ${evaluation.requiredInputsMissing.join(', ')}` },
                  { capability, stepId: step.id, inputs: input, userId }
                )
                const clarification = await generateClarificationQuestion(
                  errorInfo.missingInputs || [],
                  intentText
                )

                await emitEvent(runId, goalId, {
                  kind: 'user_input_requested',
                  message: errorInfo.message,
                  data: {
                    step_id: step.id,
                    stepId: step.id,
                    capability,
                    missingInputs: evaluation.requiredInputsMissing,
                    missingInputDetails: errorInfo.missingInputs,
                    clarificationQuestion: clarification.question,
                    clarificationOptions: clarification.options,
                    reason: evaluation.reason,
                    instructions: errorInfo.instructions,
                    governorDecision: evaluation, // PHASE 6: Store Governor evaluation for UI
                  },
                }, userId)
                continue // Skip this step, wait for inputs
              }

              // Other blocking reason
              await emitEvent(runId, goalId, {
                kind: 'execution_paused',
                message: evaluation.reason || 'Execution not allowed',
                data: { 
                  step_id: step.id,
                  stepId: step.id, 
                  capability,
                  reason: evaluation.reason,
                  governorDecision: evaluation, // PHASE 6: Store Governor evaluation for UI
                },
              }, userId)
              continue // Skip this step
            }

            // If approval required, emit approval event
            if (evaluation.needsApproval && evaluation.preview) {
              await emitEvent(runId, goalId, {
                kind: 'assisted_execute_ready',
                message: evaluation.preview.summary || 'I need your approval to proceed',
                data: {
                  step_id: step.id,
                  stepId: step.id,
                  capability,
                  preview: evaluation.preview,
                  executor: evaluation.canonicalActionType,
                  userActionRequired: evaluation.preview.summary || 'Please approve this action',
                  idempotencyKey: evaluation.idempotencyKey,
                  governorDecision: evaluation, // PHASE 6: Store Governor evaluation for UI
                },
              }, userId)
              continue // Wait for approval
            }
            
            // PHASE 6: Store Governor evaluation for allowed executions (for UI tracking)
            // This ensures the UI knows the Governor approved this action
            if (evaluation.allowExecution) {
              // Store in step metadata for later reference
              // The actual execution will happen below, but we want to track that Governor approved it
            }
          }

          // PHASE 2: Check for fallback if connector missing
          const { determineFallback, getFallbackMessage } = await import('./fallback-ladder')
          const { requiresProof, validateProof, generateProofAnchor } = await import('./proof-requirement')
          const { saveCheckpoint } = await import('./execution-checkpoint')
          
          // PHASE 10: Wrap execution in chaos hardening error handling
          try {
            // Attempt real execution (only if Governor approved)
            const result = await executeCapability(capability as any, executionContext, input)
            if (result.success) {
              stepCompleted = true
              
              // PHASE 2: Validate proof requirement for external actions
              if (requiresProof(capability)) {
                const proofValidation = validateProof(capability, result.result || result)
                if (!proofValidation.valid) {
                  // Proof missing - this is a critical error
                  await emitEvent(runId, goalId, {
                    kind: 'error',
                    message: `Execution completed but proof is missing: ${proofValidation.missing.join(', ')}`,
                    data: { 
                      step_id: step.id,
                      stepId: step.id, 
                      capability, 
                      error: 'Proof required but not provided',
                      missingProof: proofValidation.missing,
                    },
                  }, userId)
                  
                  // Save checkpoint with error
                  await saveCheckpoint(runId, goalId, step.id, 'failed', result.result, undefined, 'Proof required but not provided')
                  continue
                }
                
                // Generate proof anchor
                const proofAnchor = generateProofAnchor(capability, result.result || result)
                if (proofAnchor) {
                  // PHASE 2: Save checkpoint with proof
                  await saveCheckpoint(runId, goalId, step.id, 'completed', result.result, [proofAnchor])
                  
                  // Emit proof event (use 'result' kind with proof data)
                  await emitEvent(runId, goalId, {
                    kind: 'result',
                    message: `Done. Proof: ${proofAnchor.description}`,
                    data: {
                      step_id: step.id,
                      stepId: step.id,
                      capability,
                      proofAnchor,
                      result: result.result,
                    },
                  }, userId)
                } else {
                  await saveCheckpoint(runId, goalId, step.id, 'completed', result.result)
                }
              } else {
                // No proof required, just save checkpoint
                await saveCheckpoint(runId, goalId, step.id, 'completed', result.result)
              }
              
              // Increment execution counts after successful execution
              if (capability === 'email.send') {
                const { incrementEmailCount } = await import('./plans')
                await incrementEmailCount(userId)
                await emitEvent(runId, goalId, {
                  kind: 'cap_reached',
                  message: 'Email count incremented',
                  data: { type: 'email', step_id: step.id, stepId: step.id },
                }, userId)
              } else if (capability !== 'email.draft' && capability !== 'content.generate' && capability !== 'data.parse') {
                const { incrementExecCount } = await import('./plans')
                await incrementExecCount(userId)
                await emitEvent(runId, goalId, {
                  kind: 'cap_reached',
                  message: 'Execution count incremented',
                  data: { type: 'exec', step_id: step.id, stepId: step.id },
                }, userId)
              }
              
              // Generate calm message based on capability
              let resultMessage = `Done.`
              if (capability === 'email.send') {
                resultMessage = `Email sent.`
              } else if (capability === 'calendar.create_event') {
                resultMessage = `Calendar event created.`
              } else if (capability === 'drive.create_doc_from_template') {
                resultMessage = `Document created.`
              } else if (capability.startsWith('web.')) {
                resultMessage = `Done.`
              }

              // PHASE A3: Generate execution receipt for this step
              const { generateStepReceipt } = await import('./execution-receipts')
              const stepReceipt = await generateStepReceipt(step.id, capability, result.result, goalId, runId)

              await emitEvent(runId, goalId, {
                kind: 'result',
                message: resultMessage,
                data: { 
                  step_id: step.id,
                  stepId: step.id, 
                  capability, 
                  result: result.result,
                  receipt: stepReceipt, // PHASE A3: Include receipt in event
                },
              }, userId)
            } else {
              // PHASE A3: Generate user-friendly error message and recovery path
              const { generateExecutionError } = await import('./execution-error-handler')
              const errorInfo = await generateExecutionError(
                { message: result.error || 'Execution failed' },
                { capability, stepId: step.id, inputs: input, userId }
              )

              // PHASE 2: Check for fallback if execution failed due to missing connector
              if (errorInfo.type === 'connector_disconnected') {
                const fallback = await determineFallback(capability, userId, intentText)
                const fallbackMessage = errorInfo.message || getFallbackMessage(fallback)
                const connectorFromCapability = capability?.split('.')[0] || ''
                const { oauthProviderForConnector } = await import('@/lib/connectors/oauth-redirect')
                const oauthProvider = oauthProviderForConnector(connectorFromCapability)

                await emitEvent(runId, goalId, {
                  kind: 'integration_required',
                  message: fallbackMessage,
                  data: {
                    stepId: step.id,
                    capability,
                    fallback: fallback.method,
                    instructions: errorInfo.instructions || fallback.instructions,
                    requiresUserAction: fallback.requiresUserAction,
                    recoveryPath: errorInfo.recoveryPath,
                    reason: 'authentication',
                    connectorId: oauthProvider || connectorFromCapability,
                    resumableRunId: runId,
                  },
                }, userId)
                await emitEvent(runId, goalId, {
                  kind: 'execution_paused',
                  message: fallbackMessage,
                  data: {
                    step_id: step.id,
                    stepId: step.id,
                    reason: 'AUTHENTICATION',
                    connectorId: oauthProvider || connectorFromCapability,
                    suggestedNextAction: fallbackMessage,
                    resumableRunId: runId,
                  },
                }, userId)

                if (oauthProvider) {
                  await supabase.from('run_waits').insert({
                    run_id: runId,
                    user_id: userId,
                    wait_reason: 'AUTHENTICATION',
                    connector_id: oauthProvider,
                  })
                }
                await supabase.from('goals').update({ status: 'paused' }).eq('id', goalId)
                await supabase
                  .from('execution_runs')
                  .update({ metadata: { pausedAt: new Date().toISOString(), pausedStep: step.id } })
                  .eq('id', runId)

                // Save checkpoint as paused (waiting for fallback)
                await saveCheckpoint(runId, goalId, step.id, 'paused', undefined, undefined, result.error)
              } else {
                // PHASE A3: Emit user-friendly error with recovery path
                await emitEvent(runId, goalId, {
                  kind: 'error',
                  message: errorInfo.message,
                  data: { 
                    step_id: step.id,
                    stepId: step.id, 
                    capability, 
                    error: result.error,
                    errorType: errorInfo.type,
                    recoveryPath: errorInfo.recoveryPath,
                    instructions: errorInfo.instructions,
                  },
                }, userId)
                
                // PHASE A3: Auto-retry for transient errors
                if (errorInfo.recoveryPath === 'retry' && !result.error?.includes('not connected')) {
                  // Schedule retry after 2 seconds
                  setTimeout(async () => {
                    try {
                      const retryResult = await executeCapability(capability as any, executionContext, input)
                      if (retryResult.success) {
                        await emitEvent(runId, goalId, {
                          kind: 'result',
                          message: 'Done. (Retried successfully)',
                          data: { step_id: step.id, stepId: step.id, capability, result: retryResult.result },
                        }, userId)
                        stepCompleted = true
                        await saveCheckpoint(runId, goalId, step.id, 'completed', retryResult.result)
                      }
                    } catch (retryError) {
                      // Retry failed, emit assisted fallback
                        await emitEvent(runId, goalId, {
                        kind: 'assisted_execute_ready',
                        message: errorInfo.instructions || 'Preparing step-by-step instructions.',
                        data: {
                          step_id: step.id,
                          stepId: step.id,
                          capability,
                          instructions: errorInfo.instructions,
                        },
                      }, userId)
                    }
                  }, 2000)
                }
                
                // Save checkpoint with error
                await saveCheckpoint(runId, goalId, step.id, 'failed', undefined, undefined, result.error)
              }
            }
          } catch (executionError: any) {
            // PHASE 10: Handle execution errors with chaos hardening
            console.error(`Execution error for step ${step.id}:`, executionError)
            
            // Capture error in Sentry
            const { captureException } = await import('@/lib/utils/sentry-integration')
            captureException(executionError, {
              userId,
              runId,
              goalId,
              stepId: step.id,
              action: step.action?.type || 'unknown',
              mode: 'EXECUTE',
            })
            
            // Use unified chaos event handler
            const { handleChaosEvent } = await import('./chaos-hardening')
            const recovery = await handleChaosEvent(userId, runId, step.id, executionError)
            
            await emitEvent(runId, goalId, {
              kind: recovery.recovered ? 'execution_paused' : 'error',
              message: recovery.message,
              data: { 
                step_id: step.id,
                stepId: step.id, 
                recovery,
                event: recovery.event,
                state: recovery.state,
              },
            }, userId)
            
            // If recovery resulted in a pause, stop further execution
            if (recovery.state === 'paused') {
              executionPaused = true
              break // Exit capability loop and step loop
            }
          }
        } else if (policyDecision.mode === 'assisted_execute') {
          // Track time to first hesitation for telemetry
          const { trackTimeToFirstHesitation } = await import('./beta-telemetry')
          await trackTimeToFirstHesitation(userId, goalId, runId, startTime, 'approval')
          
          // Queue for user approval
          await emitEvent(runId, goalId, {
            kind: 'assisted_execute_ready',
            message: `I need your approval before I ${(step.description || step.title || 'execute this step').toLowerCase()}`,
            data: { 
              step_id: step.id,
              stepId: step.id, 
              capability,
              action: 'approve',
              description: step.description,
              userActionRequired: `Review and approve: ${step.description}`,
            },
          }, userId)
          
          // Send notification for approval needed
          try {
            const { sendNotification } = await import('@/lib/notifications/notification-service')
            await sendNotification({
              userId,
              type: 'input_required',
              title: 'Approval Needed',
              message: `Action requires your approval: ${step.description || step.title || 'Execute step'}`,
              priority: 'high',
              channels: ['email', 'in_app'],
              metadata: {
                goalId,
                runId,
                stepId: step.id,
                actionUrl: `/goals/${goalId}?step=${step.id}`,
                actionLabel: 'Review & Approve',
              },
            })
          } catch (error) {
            console.warn('Failed to send approval notification:', error)
          }
          
          stepCompleted = false // Will complete after approval
        } else if (policyDecision.mode === 'browser_operator') {
          // PHASE 3: Use operator selection logic
          const { selectOperator } = await import('./operator-selection')
          const operatorSelection = await selectOperator(capability, intentText, userId)
          
          if (operatorSelection.operator === 'local_operator' && !operatorSelection.available) {
            // Local Operator disconnected - use fallback
            if (operatorSelection.fallbackAvailable && operatorSelection.fallbackOperator) {
              // Emit fallback option (non-blocking)
              await emitEvent(runId, goalId, {
                kind: 'integration_required',
                message: operatorSelection.fallbackOperator === 'browser_operator'
                  ? 'Handling this using browser automation.'
                  : 'Preparing step-by-step instructions.',
                data: {
                  step_id: step.id,
                  stepId: step.id,
                  capability,
                  operator: operatorSelection.operator,
                  fallbackOperator: operatorSelection.fallbackOperator,
                  requiresUserAction: operatorSelection.requiresUserAction,
                },
              }, userId)
              
              // Continue with fallback (don't block)
              stepCompleted = false // Will complete via fallback
            } else {
              // No fallback - this shouldn't happen, but handle gracefully
              await emitEvent(runId, goalId, {
                kind: 'error',
                message: 'Unable to execute this step. Please try again.',
                data: { step_id: step.id, stepId: step.id, capability },
              }, userId)
            }
          } else {
            // Queue for browser operator execution
            await emitEvent(runId, goalId, {
              kind: 'browser_operator_ready',
              message: `Browser operator ready: ${step.description}`,
              data: { 
                step_id: step.id,
                stepId: step.id, 
                capability,
                action: 'execute_with_browser',
                description: step.description,
              },
            }, userId)
          }
          stepCompleted = false // Will complete after browser execution
        } else if (policyDecision.mode === 'simulate_with_output') {
          // Simulate capability with realistic output
          const result = await executeCapability(capability as any, executionContext, {})
          if (result.success && result.simulated) {
            stepSimulated = true
            await emitEvent(runId, goalId, {
              kind: 'plan_step_simulated',
              message: `Done.`,
              data: { step_id: step.id, stepId: step.id, capability, result: result.result, simulated: true },
            }, userId)
          }
        }
      } catch (error: any) {
        console.error(`Error executing capability ${capability}:`, error)
        // Continue with next capability
      }
    }

    recordStepEnded(runId)
    if (isStepStalledFlag(runId)) {
      clearStepStalledFlag(runId)
      continue
    }
    // Mark step as completed
    if (stepCompleted || stepSimulated) {
      executedSteps.add(step.id)
      
      // PHASE 10: Update execution state with completed step
      try {
        const supabase = await createClient()
        const { data: currentState } = await supabase
          .from('execution_states')
          .select('completed_steps')
          .eq('user_id', userId)
          .eq('execution_id', runId)
          .single()

        const completedSteps = currentState?.completed_steps || []
        completedSteps.push(step.id)

        await supabase
          .from('execution_states')
          .update({
            completed_steps: completedSteps,
            updated_at: new Date().toISOString(),
          })
          .eq('user_id', userId)
          .eq('execution_id', runId)
      } catch (error) {
        console.warn('Failed to update execution state:', error)
      }

      await emitEvent(runId, goalId, {
        kind: stepSimulated ? 'plan_step_simulated' : 'plan_step_completed',
        message: stepSimulated ? `Step completed (simulated): ${step.description}` : `Step completed: ${step.description}`,
        data: { step_id: step.id, stepId: step.id, simulated: stepSimulated },
      }, userId)
    }
  }
  }

  // PHASE 10: Update execution state to completed
  try {
    const supabase = await createClient()
    await supabase
      .from('execution_states')
      .update({
        status: executionPaused ? 'paused' : 'completed',
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId)
      .eq('execution_id', runId)
  } catch (error) {
    console.warn('Failed to update execution state:', error)
  }

  // If execution was paused, don't mark as completed
  if (executionPaused) {
    return // Execution paused, waiting for user action
  }

  // Step 4: Verify outcome
  const { verifyOutcome } = await import('./outcome-verification')
  const { data: allEvents } = await supabase
    .from('execution_events')
    .select('*')
    .eq('run_id', runId)
    .order('created_at', { ascending: true })
  
  await verifyOutcome(goalId, runId, userId, intentText, allEvents || [])
  
  // Step 5: Generate execution receipts (EXECUTE-FIRST: receipts from actual execution)
  await emitEvent(runId, goalId, {
    kind: 'action',
    message: 'Generating execution receipts...',
  }, userId)

  const { generateExecutionReceipts } = await import('./execution-receipts')
  await generateExecutionReceipts(goalId, goalType, runId)
  
  // PHASE 9: Generate shareable receipt (include browser proof anchors for share pages)
  try {
    const { generateShareableReceipt } = await import('./viral-growth')
    const { getAllCheckpoints } = await import('./execution-checkpoint')
    const { data: goal } = await supabase
      .from('goals')
      .select('intent_text, status')
      .eq('id', goalId)
      .single()
    
    if (goal && goal.status === 'completed') {
      // Calculate time saved and actions completed
      const { data: events } = await supabase
        .from('execution_events')
        .select('kind')
        .eq('run_id', runId)
      
      const actionsCompleted = events?.filter((e: any) => 
        e.kind === 'plan_step_completed' || e.kind === 'action'
      ).length || 0
      const timeSaved = Math.max(10, actionsCompleted * 5) // 5 min per action, min 10
      const checkpoints = await getAllCheckpoints(runId)
      const proofAnchors: Array<{ type: string; value: string; timestamp?: string; description?: string }> = []
      for (const cp of Object.values(checkpoints)) {
        if (cp.proofAnchors?.length) proofAnchors.push(...cp.proofAnchors)
      }
      const proofBundle = proofAnchors.length > 0 ? { proofAnchors } : undefined
      await generateShareableReceipt(
        runId,
        userId,
        goal.intent_text || 'Task completed',
        `Successfully completed: ${goal.intent_text}`,
        actionsCompleted,
        timeSaved,
        proofBundle ? { proofBundle } as { proofBundle?: Record<string, any> } : undefined
      )
    }
  } catch (error) {
    console.warn('Failed to generate shareable receipt:', error)
    // Non-critical, continue
  }

  // For fixed goals, also run the legacy pipeline for backward compatibility
  if (goalType !== 'CUSTOM_EXECUTION') {
    await executeLegacyPipeline(goalId, runId, goalType, input, supabase)
  }

  const { decideTerminalState, isSideEffectAction, hasProofAnchor } = await import('./reliability-terminal')
  const { markTerminal } = await import('./run-state')

  const { data: runEvents } = await supabase
    .from('execution_events')
    .select('data_json, kind')
    .eq('run_id', runId)
  const eventsList = (runEvents || []) as { data_json?: Record<string, unknown>; kind?: string }[]
  let proofAnchorCount = 0
  for (const ev of eventsList) {
    const d = ev.data_json || {}
    if (hasProofAnchor(d)) proofAnchorCount++
  }
  // Run outcome contract: only count side-effect steps that were actually executed (not assisted/skipped)
  const steps = (plan.steps || []) as { id?: string; action?: { type?: string }; requiredCapabilities?: string[] }[]
  let sideEffectCount = 0
  for (const step of steps) {
    if (!executedSteps.has(step.id!)) continue
    const type = step.action?.type || step.requiredCapabilities?.[0]
    if (type && isSideEffectAction(type)) sideEffectCount++
  }
  const decision = decideTerminalState(sideEffectCount, proofAnchorCount)

  if (decision.terminal === 'COMPLETE_WITH_PROOF' && decision.proof_anchor_count <= 0) {
    throw new Error('INVARIANT_VIOLATION: COMPLETE_WITH_PROOF requires proof_anchor_count > 0')
  }
  if (decision.terminal === 'NEEDS_VERIFICATION' && (sideEffectCount <= 0 || decision.proof_anchor_count !== 0)) {
    throw new Error('INVARIANT_VIOLATION: NEEDS_VERIFICATION requires side_effect_count > 0 and proof_anchor_count === 0')
  }

  const completionData: Record<string, unknown> = {
    stepsExecuted: executedSteps.size,
    totalSteps: plan.steps.length,
    terminal: decision.terminal,
    proof_anchor_count: decision.proof_anchor_count,
    side_effect_count: decision.side_effect_count,
  }
  if (decision.verification_instructions) {
    completionData.verification_instructions = decision.verification_instructions
  }
  const { data: existingRun } = await supabase
    .from('execution_runs')
    .select('metadata')
    .eq('id', runId)
    .single()
  const runMeta = (existingRun as any)?.metadata || {}
  await supabase
    .from('execution_runs')
    .update({
      status: 'completed',
      ended_at: new Date().toISOString(),
      metadata: { ...runMeta, terminal: decision.terminal },
    })
    .eq('id', runId)
  const { clearLeaderLease } = await import('./run-leader')
  await clearLeaderLease(runId, supabase)

  await supabase
    .from('goals')
    .update({
      status: 'completed',
      completed_at: new Date().toISOString(),
    })
    .eq('id', goalId)

  logRunObservability('TERMINAL_SET', { goalId, runId, timestamp: new Date().toISOString(), terminal: decision.terminal })

  // RELIANCE LAYER: Check assertion policies before marking complete
  if (decision.terminal === 'COMPLETE_WITH_PROOF') {
    try {
      const { data: goalData } = await supabase.from('goals').select('organization_id, type, domain').eq('id', goalId).single()
      
      if (goalData?.organization_id) {
        const { checkPolicyRequirement } = await import('@/lib/reliance/assertion-policy')
        
        // Map goal type to subject type
        const subjectTypeMap: Record<string, any> = {
          download_invoice: 'invoice',
          cancel_subscription: 'renewal',
          request_refund: 'refund',
          verify_account: 'ticket',
        }
        
        const subjectType = subjectTypeMap[goalData.type] || 'commitment'
        const checkResult = await checkPolicyRequirement(
          goalData.organization_id,
          subjectType,
          runId,
          'outbound'
        )

        if (!checkResult.passed && checkResult.reason) {
          // Policy check failed - block or warn based on enforcement mode
          // For now, log warning but allow completion
          console.warn(`Policy check failed for run ${runId}: ${checkResult.reason}`)
        }
      }
    } catch (error) {
      console.warn('Failed to check assertion policy:', error)
    }

    // AUTONOMOUS OPERATOR CORE: Outcome ownership + ≥2 independence classes (document_proof = artifact)
    try {
      const { onRunCompletion } = await import('@/lib/autonomous/integration')
      const { data: goalRow } = await supabase.from('goals').select('input_json, type').eq('id', goalId).single()
      const { data: respRow } = await supabase.from('responsibilities').select('id').eq('goal_id', goalId).limit(1).single()
      const targetState = (goalRow?.input_json as Record<string, unknown>) || {}
      const verificationSources = [
        { sourceType: 'interface_state' as const, value: { stepsExecuted: executedSteps.size, proofAnchorCount: decision.proof_anchor_count }, agrees: true },
        { sourceType: 'document_proof' as const, value: { proofAnchorCount: decision.proof_anchor_count, artifact: true }, agrees: decision.proof_anchor_count > 0, independenceClass: 'artifact' as const },
      ]
      await onRunCompletion({
        runId,
        goalId,
        goalType: (goalRow as any)?.type,
        responsibilityId: respRow?.id,
        targetState,
        verificationSources,
      })
    } catch (error) {
      console.warn('Autonomous operator onRunCompletion failed:', error)
    }
  }

  await emitEvent(runId, goalId, {
    kind: 'execution_completed',
    message: decision.terminal === 'COMPLETE_WITH_PROOF' ? 'Done — here\'s proof.' : 'Goal execution completed',
    data: completionData,
  }, userId)

  // PHASE 1: Create obligation from successful execution
  if (decision.terminal === 'COMPLETE_WITH_PROOF') {
    try {
      const { createObligationFromExecution } = await import('@/lib/ownership/obligation-memory')
      const { recordAutonomousOutcome } = await import('@/lib/ownership/trust-transition')
      const { recordPrevention } = await import('@/lib/ownership/prevention-history')
      const { observeAction } = await import('@/lib/initiative/pattern-learning')
      
      const { data: goal } = await supabase.from('goals').select('intent_text, domain, goal_type').eq('id', goalId).single()
      const { data: responsibility } = await supabase.from('responsibilities').select('id').eq('goal_id', goalId).single()
      
      // Create obligation
      const obligation = await createObligationFromExecution(userId, {
        id: runId,
        goalId,
        responsibilityId: responsibility?.id,
        intentText: goal?.intent_text || '',
        domain: goal?.domain || undefined,
        terminal: decision.terminal,
        endedAt: new Date(),
      })

      // Record autonomous outcome for trust transition
      await recordAutonomousOutcome(userId)

      // PHASE 5: Observe action for pattern learning
      try {
        const actionType = goal?.goal_type || goalType || 'custom'
        await observeAction(userId, actionType, goal?.domain || undefined)
      } catch (error) {
        console.warn('Failed to observe action for pattern learning:', error)
      }

      // OPERATIONS INBOX: Check if run resolves an operation item
      try {
        const { checkRunResolvesOperationItem } = await import('@/lib/inbox/execution-attachment')
        await checkRunResolvesOperationItem(runId, decision.terminal)
      } catch (error) {
        console.warn('Failed to check run resolves operation item:', error)
      }

      // PREVENTIVE OPERATIONS: Check if run completes a preventive action
      try {
        const { checkPreventiveActionOutcome } = await import('@/lib/preventive/intervention-engine')
        const { data: preventiveAction } = await supabase
          .from('preventive_actions')
          .select('id')
          .eq('execution_run_id', runId)
          .eq('outcome', 'pending')
          .single()

        if (preventiveAction) {
          await checkPreventiveActionOutcome(preventiveAction.id, runId)
        }
      } catch (error) {
        console.warn('Failed to check preventive action outcome:', error)
      }

      // ECONOMIC CONTROL: Check if run completes an adjustment action
      try {
        const { data: adjustmentAction } = await supabase
          .from('adjustment_actions')
          .select('id, adjustment_plan_id')
          .eq('execution_run_id', runId)
          .eq('status', 'executing')
          .single()

        if (adjustmentAction) {
          await supabase
            .from('adjustment_actions')
            .update({
              status: 'completed',
              actual_savings: 0, // Would calculate actual savings
            })
            .eq('id', adjustmentAction.id)

          // Check if plan is complete
          const { data: remainingActions } = await supabase
            .from('adjustment_actions')
            .select('id')
            .eq('adjustment_plan_id', adjustmentAction.adjustment_plan_id)
            .in('status', ['pending', 'executing'])
            .limit(1)
            .single()

          if (!remainingActions) {
            // All actions completed
            await supabase
              .from('adjustment_plans')
              .update({
                status: 'completed',
                completed_at: new Date().toISOString(),
              })
              .eq('id', adjustmentAction.adjustment_plan_id)
          }
        }
      } catch (error) {
        console.warn('Failed to check adjustment action outcome:', error)
      }

      // Record prevention if this was a problem avoided
      if (decision.terminal === 'COMPLETE_WITH_PROOF' && decision.proof_anchor_count > 0) {
        const intentLower = (goal?.intent_text || '').toLowerCase()
        let preventionType: 'prevented_charge' | 'avoided_follow_up' | 'auto_handled_renewal' | 'caught_price_increase' | 'prevented_duplicate' | 'other' = 'other'
        
        if (intentLower.includes('cancel') || intentLower.includes('prevent')) {
          preventionType = 'prevented_charge'
        } else if (intentLower.includes('refund') || intentLower.includes('follow')) {
          preventionType = 'avoided_follow_up'
        } else if (intentLower.includes('renewal') || intentLower.includes('renew')) {
          preventionType = 'auto_handled_renewal'
        } else if (intentLower.includes('price') || intentLower.includes('increase')) {
          preventionType = 'caught_price_increase'
        } else if (intentLower.includes('duplicate')) {
          preventionType = 'prevented_duplicate'
        }

        await recordPrevention(userId, {
          obligationId: obligation?.id,
          preventionType,
          description: `Prevented issue: ${goal?.intent_text || 'Problem avoided'}`,
        })
      }
    } catch (error) {
      // Non-critical - log but don't fail execution
      console.error('Failed to create obligation/record prevention:', error)
    }
  }

  // PHASE 1-2: Generate proof story for verified successes
  if (decision.terminal === 'COMPLETE_WITH_PROOF') {
    try {
      // PHASE 1: Create incident page for high-impact outcomes
      if (decision.terminal === 'COMPLETE_WITH_PROOF' && decision.proof_anchor_count > 0) {
        try {
          const { createIncidentPage } = await import('@/lib/distribution/incident-pages')
          // Determine prevented category from intent
          const lowerIntent = intentText.toLowerCase()
          let preventedCategory: 'subscription_renewal' | 'billing_issue' | 'refund_problem' | 'duplicate_charge' | 'price_increase' | 'unused_subscription' | null = null
          
          if (lowerIntent.includes('subscription') && (lowerIntent.includes('cancel') || lowerIntent.includes('stop') || lowerIntent.includes('renew'))) {
            preventedCategory = 'subscription_renewal'
          } else if (lowerIntent.includes('refund')) {
            preventedCategory = 'refund_problem'
          } else if (lowerIntent.includes('duplicate') || lowerIntent.includes('double')) {
            preventedCategory = 'duplicate_charge'
          } else if (lowerIntent.includes('price') && (lowerIntent.includes('increase') || lowerIntent.includes('change'))) {
            preventedCategory = 'price_increase'
          } else if (lowerIntent.includes('unused') || lowerIntent.includes('unused subscription')) {
            preventedCategory = 'unused_subscription'
          } else if (lowerIntent.includes('charge') || lowerIntent.includes('billing')) {
            preventedCategory = 'billing_issue'
          }
          
          if (preventedCategory) {
            await createIncidentPage(runId, userId, decision.terminal, preventedCategory)
          }
        } catch (error) {
          // Non-fatal
          console.warn('Failed to create incident page:', error)
        }
      }
      
      const { generateProofStory, saveProofStory } = await import('./proof-story-generator')
      const { data: goalData } = await supabase.from('goals').select('type, intent_text').eq('id', goalId).single()
      const { data: eventsData } = await supabase
        .from('execution_events')
        .select('kind, message, data_json')
        .eq('run_id', runId)
        .order('created_at', { ascending: true })
      
      const story = await generateProofStory({
        runId,
        goalId,
        userId,
        intentText: intentText,
        goalType: goalData?.type,
        terminal: decision.terminal,
        proofAnchorCount: decision.proof_anchor_count,
        sideEffectCount: decision.side_effect_count,
        events: (eventsData || []).map((e: any) => ({
          kind: e.kind,
          data: e.data_json || {},
          message: e.message,
        })),
        metadata: runMeta,
        monitorTriggered: (runMeta as any)?.monitorTriggered === true,
      })
      
      if (story) {
        await saveProofStory(story)
        
        // PHASE 2: Deliver webhook for proof.generated
        try {
          const { getWebhookEndpoints, deliverWebhook } = await import('@/lib/integrations/webhooks')
          const { data: goalData } = await supabase.from('goals').select('organization_id').eq('id', goalId).single()
          if (goalData?.organization_id) {
            const endpoints = await getWebhookEndpoints(goalData.organization_id)
            const proofEndpoints = endpoints.filter(e => 
              e.active && e.eventTypes.includes('proof.generated')
            )
            
            for (const endpoint of proofEndpoints) {
              await deliverWebhook(
                endpoint.id,
                'proof.generated',
                {
                  storyId: story.id,
                  runId,
                  goalId,
                  headline: story.headline,
                  impactValue: story.impactValue,
                }
              ).catch(() => {
                // Non-fatal, retry logic handles it
              })
            }
          }
        } catch (error) {
          // Non-fatal
        }
      }
    } catch (error) {
      console.warn('Failed to generate proof story (non-fatal):', error)
    }
  }

  // Launch Monetization: record usage and deduct credits (durable ledger)
  try {
    const { recordRunUsage } = await import('@/lib/billing/execution-gate')
    const { getRunSelectedAction } = await import('./run-metadata')
    const selectedAction = getRunSelectedAction(runMeta)
    await recordRunUsage(userId, runId, goalId, selectedAction)
  } catch (e) {
    console.warn('recordRunUsage failed (non-fatal):', (e as Error).message)
  }

  logRunObservability('TERMINAL_STATE', {
    goalId,
    runId,
    timestamp: new Date().toISOString(),
    terminal: decision.terminal,
  })

  // Send notification for goal completion
  try {
    const { sendNotification } = await import('./retention-loop-prod')
    await sendNotification(userId, 'goal_completed', 'Goal Completed', `Your goal "${intentText.substring(0, 50)}${intentText.length > 50 ? '...' : ''}" has been completed successfully.`, {
      priority: 'medium',
      metadata: {
        goalId,
        runId,
        stepsExecuted: executedSteps.size,
        totalSteps: plan.steps.length,
      },
    })
  } catch (error) {
    console.warn('Failed to send goal completion notification:', error)
  }

  // PHASE 7: Check and emit payment readiness event
  try {
    const { checkAndEmitPaymentReadiness } = await import('./payment-readiness')
    await checkAndEmitPaymentReadiness(userId).catch(() => {
      // Non-fatal, just log
    })
  } catch (error) {
    // Non-fatal
  }

  // PHASE 1: Record run guarantees
  try {
    const { recordCompletedRunGuarantees } = await import('@/lib/enterprise/run-guarantees')
    const executionTimeMs = runMeta?.executionTimeMs || 0
    const retryCount = (runMeta as any)?.retryCount || 0
    await recordCompletedRunGuarantees(
      runId,
      decision.terminal,
      decision.proof_anchor_count,
      decision.side_effect_count,
      retryCount,
      executionTimeMs
    )
  } catch (error) {
    console.warn('Failed to record run guarantees:', error)
  }

  // PHASE 4: Schedule run immutability (24h after completion)
  try {
    const { scheduleRunImmutability } = await import('@/lib/enterprise/immutability')
    await scheduleRunImmutability(runId, new Date())
  } catch (error) {
    console.warn('Failed to schedule run immutability:', error)
  }

  // PHASE 6: Update domain reliability metrics
  try {
    const { updateDomainReliability } = await import('@/lib/enterprise/domain-reliability')
    const { data: goalData } = await supabase.from('goals').select('organization_id').eq('id', goalId).single()
    const domain = runMeta?.domain || goalData?.domain
    const executionTimeMs = runMeta?.executionTimeMs || 0
    
    let result: 'success' | 'failure' | 'manual_assist' = 'success'
    if (decision.terminal === 'NEEDS_YOU' || decision.terminal === 'NEEDS_VERIFICATION') {
      result = 'manual_assist'
    } else if (decision.terminal === 'FAILED') {
      result = 'failure'
    }
    
    if (domain) {
      await updateDomainReliability(
        domain,
        result,
        executionTimeMs,
        goalData?.organization_id,
        userId
      )
    }
  } catch (error) {
    console.warn('Failed to update domain reliability:', error)
  }

  // PHASE 7: Emit SLA events
  try {
    const { emitSLAEvent } = await import('@/lib/enterprise/sla-events')
    const { data: goalData } = await supabase.from('goals').select('organization_id').eq('id', goalId).single()
    
    if (decision.terminal === 'COMPLETE_WITH_PROOF') {
      // Track first action completed for activation analytics
      try {
        const { trackEvent } = await import('@/lib/analytics/events')
        const { count: completedCount } = await supabase
          .from('execution_runs')
          .select('*', { count: 'exact', head: true })
          .eq('user_id', userId)
          .eq('status', 'completed')
        
        if (completedCount === 1) {
          await trackEvent('first_action_completed', `session_${userId}`, userId)
        }
      } catch (error) {
        // Non-fatal - analytics should never break execution
        console.warn('Failed to track first_action_completed:', error)
      }
      await emitSLAEvent('RunCompleted', {
        runId,
        organizationId: goalData?.organization_id,
        userId,
        domain: runMeta?.domain,
      })
    } else if (decision.terminal === 'NEEDS_YOU') {
      await emitSLAEvent('ManualAssistRequired', {
        runId,
        organizationId: goalData?.organization_id,
        userId,
        domain: runMeta?.domain,
      })

      // OPERATIONS INBOX: Create operation item for blocked run
      if (goalData?.organization_id) {
        try {
          const { ingestFromBlockedRun } = await import('@/lib/inbox/ingestion')
          await ingestFromBlockedRun(goalData.organization_id, runId, 'Execution blocked - requires manual assistance')
        } catch (error) {
          console.warn('Failed to create operation item for blocked run:', error)
        }
      }
    }
  } catch (error) {
    console.warn('Failed to emit SLA event:', error)
  }

  // PHASE 2: Deliver webhooks for responsibility events
  try {
    const { getWebhookEndpoints, deliverWebhook } = await import('@/lib/integrations/webhooks')
    const { data: goalData } = await supabase.from('goals').select('organization_id').eq('id', goalId).single()
    
    if (goalData?.organization_id) {
      const eventType = decision.terminal === 'COMPLETE_WITH_PROOF'
        ? 'responsibility.completed'
        : decision.terminal === 'NEEDS_YOU'
        ? 'responsibility.blocked'
        : 'responsibility.failed'
      
      const endpoints = await getWebhookEndpoints(goalData.organization_id)
      const relevantEndpoints = endpoints.filter(e => 
        e.active && e.eventTypes.includes(eventType as any)
      )
      
      for (const endpoint of relevantEndpoints) {
        await deliverWebhook(
          endpoint.id,
          eventType as any,
          {
            runId,
            goalId,
            terminal: decision.terminal,
            proofAnchorCount: decision.proof_anchor_count,
          }
        ).catch(() => {
          // Non-fatal, retry logic handles it
        })
      }
    }
  } catch (error) {
    console.warn('Failed to deliver webhook:', error)
  }

  // PHASE: Initiative Engine - Continue automatically if work is missing
  try {
    const { checkAndContinueAfterCompletion } = await import('./initiative-engine-enhanced')
    const outcomeContract = (plan as any).outcomeContract
    if (outcomeContract) {
      await checkAndContinueAfterCompletion(
        runId,
        userId,
        outcomeContract,
        { task: intentText, completedCriteria: Array.from(executedSteps) }
      )
    }
  } catch (error) {
    console.warn('Initiative engine failed:', error)
    // Don't fail execution if initiative engine fails
  }

  // Auto-create proof page for viral growth
  try {
    const { autoCreateProofPage } = await import('./auto-proof-page')
    await autoCreateProofPage(goalId, runId, userId)
  } catch (error) {
    console.warn('Failed to auto-create proof page:', error)
    // Don't fail execution if proof page creation fails
  }

  // COMMITMENT OWNERSHIP: Record commitment occurrence if goal fulfills a commitment
  if (decision.terminal === 'COMPLETE_WITH_PROOF') {
    try {
      const { recordCommitmentOccurrence } = await import('@/lib/commitment/commitment-model')
      const { data: goalData } = await supabase.from('goals').select('organization_id, type, domain').eq('id', goalId).single()
      
      if (goalData?.organization_id) {
        // Check if this goal type matches any commitments
        const goalType = goalData.type
        const domain = runMeta?.domain || goalData.domain
        
        // Get commitments that might be fulfilled by this goal
        const { data: commitments } = await supabase
          .from('commitments')
          .select('id, category, domain')
          .eq('organization_id', goalData.organization_id)
          .in('status', ['healthy', 'due_soon', 'overdue'])
        
        for (const commitment of commitments || []) {
          // Match by category and domain
          const categoryMatch = (
            (goalType === 'download_invoice' && commitment.category === 'billing') ||
            (goalType === 'cancel_subscription' && commitment.category === 'billing') ||
            (goalType === 'verify_account' && commitment.category === 'support') ||
            (commitment.category === 'billing' && goalType?.includes('invoice'))
          )
          
          const domainMatch = !commitment.domain || !domain || commitment.domain === domain
          
          if (categoryMatch && domainMatch) {
            // Record occurrence
            await recordCommitmentOccurrence(commitment.id, {
              detectedVia: 'signal',
              proofId: decision.proof_anchor_count > 0 ? runId : undefined,
              verified: decision.terminal === 'COMPLETE_WITH_PROOF',
              metadata: {
                goal_id: goalId,
                run_id: runId,
                goal_type: goalType,
              },
            })
          }
        }
      }
    } catch (error) {
      console.warn('Failed to record commitment occurrence:', error)
    }
  }
  } finally {
    if (demotedRuns.has(runId)) {
      demotedRuns.delete(runId)
      return
    }
    stopHeartbeat()
  }
}

/**
 * Resume execution step loop after browser NEEDS_YOU (e.g. CAPTCHA done).
 * Used by resume-run.ts. Loads goal and runs pipeline with stored plan only.
 */
export async function executeGoalPipelineResume(
  goalId: string,
  runId: string,
  userId: string,
  supabase: Awaited<ReturnType<typeof createClient>>,
  planSteps: PlanStepCanonical[]
): Promise<void> {
  const { data: goal, error } = await supabase
    .from('goals')
    .select('id, type, input_json, intent_text, constraints_json')
    .eq('id', goalId)
    .single()
  if (error || !goal) throw new Error(`Goal not found: ${goalId}`)
  const g = goal as { type: GoalType; input_json?: GoalInput; intent_text?: string; constraints_json?: ExecutionConstraints }
  const input: GoalInput = g.input_json || {}
  const intentText = g.intent_text || 'Resumed execution'
  const constraints: ExecutionConstraints = g.constraints_json || { speed: 'normal', riskTolerance: 'medium', maxSteps: 10, recurrence: 'once' }
  await executeGoalPipeline(goalId, runId, g.type, input, intentText, constraints, userId, supabase, planSteps)
}

/**
 * Resume goal with a new run instance. Used by POST /api/goals/[id]/resume.
 * Old run must already be marked terminal; this starts pipeline with newRunId.
 */
export async function resumeGoalWithNewRun(goalId: string, newRunId: string, userId: string): Promise<void> {
  const supabase = await createClient()
  const { data: goal, error: goalErr } = await supabase
    .from('goals')
    .select('id, type, input_json, intent_text, constraints_json')
    .eq('id', goalId)
    .single()
  if (goalErr || !goal) throw new Error(`Goal not found: ${goalId}`)
  const g = goal as { type: GoalType; input_json?: GoalInput; intent_text?: string; constraints_json?: ExecutionConstraints }
  const input: GoalInput = g.input_json || {}
  const intentText = g.intent_text || 'Resumed execution'
  const constraints: ExecutionConstraints = g.constraints_json || {
    speed: 'normal',
    riskTolerance: 'medium',
    maxSteps: 10,
    recurrence: 'once',
  }
  const { registerRun } = await import('./run-state')
  const { logRunObservability } = await import('./observability-run')
  registerRun(newRunId, goalId)
  logRunObservability('RUN_RESUMED_NEW_INSTANCE', { goalId, runId: newRunId, timestamp: new Date().toISOString() })
  executeGoalPipeline(goalId, newRunId, g.type, input, intentText, constraints, userId, supabase).catch(async (error: any) => {
    console.error(`Error resuming goal ${goalId}:`, error)
    const isFatalInvariant = error?.message?.includes('INVARIANT_VIOLATION') || error?.message?.includes('DOUBLE_TERMINAL_ATTEMPT')
    if (isFatalInvariant) {
      try {
        await insertFatalInvariantEvent(supabase, goalId, newRunId, error.message)
      } catch (e) {
        console.error('Failed to insert FATAL_INVARIANT event:', e)
      }
    }
    if (!isFatalInvariant) {
      try {
        await emitEvent(newRunId, goalId, { kind: 'error', message: error.message || "I couldn't complete this.", data: { error: error.message } }, userId)
      } catch {
        // Run may already be terminal
      }
    }
    await supabase.from('execution_runs').update({ status: 'failed', ended_at: new Date().toISOString(), error: error.message }).eq('id', newRunId)
    await supabase.from('goals').update({ status: 'failed', error_message: error.message }).eq('id', goalId)
  })
}

/**
 * Execute legacy pipeline for fixed goals
 * This maintains backward compatibility with existing implementations
 */
async function executeLegacyPipeline(
  goalId: string,
  runId: string,
  goalType: GoalType,
  input: GoalInput,
  supabase: any
): Promise<void> {
  switch (goalType) {
    case 'GET_CLIENTS':
      await executeGetClientsPipeline(goalId, runId, input, supabase)
      break
    case 'APPLY_JOBS':
      await executeApplyJobsPipeline(goalId, runId, input, supabase)
      break
    case 'RUN_SOCIAL':
      await executeRunSocialPipeline(goalId, runId, input, supabase)
      break
    // CUSTOM_EXECUTION doesn't have a legacy pipeline
  }
}

/**
 * GET_CLIENTS Pipeline - Now uses Autonomous Revenue Engine
 */
async function executeGetClientsPipeline(
  goalId: string,
  runId: string,
  input: GoalInput,
  supabase: any
): Promise<void> {
  // Get user_id from goal
  const { data: goal } = await supabase
    .from('goals')
    .select('user_id')
    .eq('id', goalId)
    .single()

  if (!goal) {
    throw new Error('Goal not found')
  }

  // Use new Autonomous Revenue Engine
  const { executeAutonomousRevenueEngine } = await import('./pipelines/autonomous-revenue-engine')
  await executeAutonomousRevenueEngine(goalId, runId, input as any, goal.user_id, supabase)
}

/**
 * APPLY_JOBS Pipeline (legacy)
 */
async function executeApplyJobsPipeline(
  goalId: string,
  runId: string,
  input: GoalInput,
  supabase: any
): Promise<void> {
  const { ApplyJobsPipeline } = await import('./pipelines/apply-jobs')
  await ApplyJobsPipeline.execute(goalId, runId, input as any, supabase)
}

/**
 * RUN_SOCIAL Pipeline (legacy)
 */
async function executeRunSocialPipeline(
  goalId: string,
  runId: string,
  input: GoalInput,
  supabase: any
): Promise<void> {
  const { RunSocialPipeline } = await import('./pipelines/run-social')
  await RunSocialPipeline.execute(goalId, runId, input as any, supabase)
}
