/**
 * Liveness guarantee: strategy escalation, bounded time, no infinite waiting.
 * Strategies: native → browser → assisted → needs_you
 * Per-strategy soft timeouts; 5min hard run limit; step stall 45s.
 */

export type ExecutionStrategy = 'native' | 'browser' | 'assisted' | 'needs_you'

const STRATEGY_ORDER: ExecutionStrategy[] = ['native', 'browser', 'assisted', 'needs_you']

const STRATEGY_SOFT_MS_PROD: Record<ExecutionStrategy, number> = {
  native: 45_000,
  browser: 90_000,
  assisted: 120_000,
  needs_you: Infinity,
}
const STRATEGY_SOFT_MS_TEST: Record<ExecutionStrategy, number> = {
  native: 2_000,
  browser: 2_000,
  assisted: 2_000,
  needs_you: Infinity,
}

function getStrategySoftMs(): Record<ExecutionStrategy, number> {
  return process.env.NODE_ENV === 'test' ? STRATEGY_SOFT_MS_TEST : STRATEGY_SOFT_MS_PROD
}

export const STEP_STALL_MS = process.env.NODE_ENV === 'test' ? 2_000 : 45_000
export const RUN_HARD_LIMIT_MS = process.env.NODE_ENV === 'test' ? 10_000 : 5 * 60 * 1000

interface RunLivenessState {
  goalId: string
  currentStrategy: ExecutionStrategy
  strategyStartedAt: number
  strategiesTried: Set<ExecutionStrategy>
  runStartedAt: number
  currentStepStartedAt: number | null
  currentStepId: string | null
  stepStalled: boolean
}

const runState = new Map<string, RunLivenessState>()

export function getStrategyTimeoutMs(strategy: ExecutionStrategy): number {
  return getStrategySoftMs()[strategy]
}

export function getNextStrategy(current: ExecutionStrategy): ExecutionStrategy {
  const i = STRATEGY_ORDER.indexOf(current)
  return i < 0 || i >= STRATEGY_ORDER.length - 1 ? 'needs_you' : STRATEGY_ORDER[i + 1]
}

/** Register run for liveness tracking. Call at pipeline start. */
export function registerRunLiveness(runId: string, goalId: string): void {
  const now = Date.now()
  runState.set(runId, {
    goalId,
    currentStrategy: 'native',
    strategyStartedAt: now,
    strategiesTried: new Set(['native']),
    runStartedAt: now,
    currentStepStartedAt: null,
    currentStepId: null,
    stepStalled: false,
  })
}

export function getCurrentStrategy(runId: string): ExecutionStrategy | null {
  return runState.get(runId)?.currentStrategy ?? null
}

export function getStrategyStartedAt(runId: string): number | null {
  return runState.get(runId)?.strategyStartedAt ?? null
}

export function getRunStartedAt(runId: string): number | null {
  return runState.get(runId)?.runStartedAt ?? null
}

/** True if current strategy soft timeout exceeded. */
export function isStrategyTimedOut(runId: string): boolean {
  const s = runState.get(runId)
  if (!s) return false
  const limit = getStrategySoftMs()[s.currentStrategy]
  if (limit === Infinity) return false
  return Date.now() - s.strategyStartedAt >= limit
}

/** True if a step has been in progress >= STEP_STALL_MS with no completion. */
export function isStepStalled(runId: string): boolean {
  const s = runState.get(runId)
  if (!s || s.currentStepStartedAt == null) return false
  return Date.now() - s.currentStepStartedAt >= STEP_STALL_MS
}

/** True if run has exceeded RUN_HARD_LIMIT_MS. */
export function isRunTimedOut(runId: string): boolean {
  const s = runState.get(runId)
  if (!s) return false
  return Date.now() - s.runStartedAt >= RUN_HARD_LIMIT_MS
}

/** Elapsed ms since strategy start. */
export function getStrategyElapsedMs(runId: string): number | null {
  const started = getStrategyStartedAt(runId)
  return started == null ? null : Date.now() - started
}

/** Elapsed ms since run start. */
export function getRunElapsedMs(runId: string): number | null {
  const started = getRunStartedAt(runId)
  return started == null ? null : Date.now() - started
}

/** Whether we are still within current strategy timeout (heartbeat may emit STILL_WORKING). */
export function withinStrategyTimeout(runId: string): boolean {
  const s = runState.get(runId)
  if (!s) return true
  const limit = getStrategySoftMs()[s.currentStrategy]
  if (limit === Infinity) return true
  return Date.now() - s.strategyStartedAt < limit
}

/** Record that a step started (for stall detection). */
export function recordStepStarted(runId: string, stepId?: string): void {
  const s = runState.get(runId)
  if (s) {
    s.currentStepStartedAt = Date.now()
    s.currentStepId = stepId ?? null
  }
}

export function getCurrentStepId(runId: string): string | null {
  return runState.get(runId)?.currentStepId ?? null
}

/** Clear step start (after step completes or is cancelled). */
export function recordStepEnded(runId: string): void {
  const s = runState.get(runId)
  if (s) {
    s.currentStepStartedAt = null
    s.currentStepId = null
  }
}

/** Mark step as stalled (called when stall detected). */
export function setStepStalled(runId: string): void {
  const s = runState.get(runId)
  if (s) s.stepStalled = true
}

export function isStepStalledFlag(runId: string): boolean {
  return runState.get(runId)?.stepStalled ?? false
}

export function clearStepStalledFlag(runId: string): void {
  const s = runState.get(runId)
  if (s) s.stepStalled = false
}

/**
 * Escalate to next strategy. Returns new strategy; updates state.
 * Never retries same strategy.
 */
export function escalateStrategy(runId: string): { from: ExecutionStrategy; to: ExecutionStrategy } {
  const s = runState.get(runId)
  if (!s) return { from: 'native', to: 'needs_you' }
  const from = s.currentStrategy
  let to = getNextStrategy(from)
  while (s.strategiesTried.has(to) && to !== 'needs_you') {
    to = getNextStrategy(to)
  }
  s.strategiesTried.add(to)
  s.currentStrategy = to
  s.strategyStartedAt = Date.now()
  s.currentStepStartedAt = null
  s.currentStepId = null
  s.stepStalled = false
  return { from, to }
}

/** Apply a strategy switch that was already committed (e.g. by DB CAS). Used by tryEscalateStrategy. */
export function applyStrategySwitch(runId: string, to: ExecutionStrategy): void {
  const s = runState.get(runId)
  if (!s) return
  s.strategiesTried.add(to)
  s.currentStrategy = to
  s.strategyStartedAt = Date.now()
  s.currentStepStartedAt = null
  s.currentStepId = null
  s.stepStalled = false
}

const strategySwitchLock = new Map<string, number>()
const SWITCH_LOCK_TTL_MS = 3000

export function isStrategySwitchLocked(runId: string): boolean {
  const at = strategySwitchLock.get(runId)
  if (at == null) return false
  if (Date.now() - at > SWITCH_LOCK_TTL_MS) {
    strategySwitchLock.delete(runId)
    return false
  }
  return true
}

export function setStrategySwitchLock(runId: string): void {
  strategySwitchLock.set(runId, Date.now())
}

export function clearStrategySwitchLock(runId: string): void {
  strategySwitchLock.delete(runId)
}

export function cleanupRunLiveness(runId: string): void {
  runState.delete(runId)
}
