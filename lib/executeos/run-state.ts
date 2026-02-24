/**
 * Run lifecycle state and heartbeat hardening.
 * - Run must be RUNNING or TERMINAL.
 * - Heartbeat only if RUNNING, and last event was not STILL_WORKING.
 * - On terminal: stop heartbeat, clear timers, mark TERMINAL.
 */

export type RunLifecycleState = 'RUNNING' | 'TERMINAL'

const runState = new Map<string, RunLifecycleState>()
const runToGoal = new Map<string, string>()
const lastEmittedKind = new Map<string, string>()
const terminalSetOnce = new Set<string>()

export function getRunState(runId: string): RunLifecycleState | undefined {
  return runState.get(runId)
}

export function isTerminal(runId: string): boolean {
  return runState.get(runId) === 'TERMINAL'
}

export function setRunState(runId: string, state: RunLifecycleState, goalId?: string): void {
  runState.set(runId, state)
  if (goalId) runToGoal.set(runId, goalId)
  if (state === 'TERMINAL') {
    terminalSetOnce.add(runId)
  }
}

export function getGoalIdForRun(runId: string): string | undefined {
  return runToGoal.get(runId)
}

export function assertRunBelongsToGoal(runId: string, goalId: string): void {
  const expected = runToGoal.get(runId)
  if (expected != null && expected !== goalId) {
    throw new Error(`INVARIANT_VIOLATION: runId ${runId} does not belong to goalId ${goalId} (expected ${expected})`)
  }
  if (expected == null) runToGoal.set(runId, goalId)
}

/** Runtime invariant: run exists for goal; optionally run must not be terminal (for non-terminal events). */
export function assertRunOwnership(goalId: string, runId: string, options?: { requireNotTerminal?: boolean }): void {
  assertRunBelongsToGoal(runId, goalId)
  if (options?.requireNotTerminal && runState.get(runId) === 'TERMINAL') {
    throw new Error(`INVARIANT_VIOLATION: cannot emit non-terminal event for terminal run ${runId}`)
  }
}

export function registerRun(runId: string, goalId: string): void {
  runState.set(runId, 'RUNNING')
  runToGoal.set(runId, goalId)
}

export function markTerminal(runId: string): void {
  if (terminalSetOnce.has(runId)) {
    throw new Error('DOUBLE_TERMINAL_ATTEMPT')
  }
  runState.set(runId, 'TERMINAL')
  terminalSetOnce.add(runId)
  lastEmittedKind.delete(runId)
}

export function setLastEmittedKind(runId: string, kind: string): void {
  lastEmittedKind.set(runId, kind)
}

export function wasLastEventStillWorking(runId: string): boolean {
  return lastEmittedKind.get(runId) === 'STILL_WORKING'
}

export function canEmitHeartbeat(runId: string): boolean {
  if (runState.get(runId) !== 'RUNNING') return false
  if (lastEmittedKind.get(runId) === 'STILL_WORKING') return false
  return true
}

export function cleanupRun(runId: string): void {
  runState.delete(runId)
  runToGoal.delete(runId)
  lastEmittedKind.delete(runId)
}

export function hasNonTerminalRunForGoal(goalId: string): boolean {
  for (const [rid, gid] of runToGoal) {
    if (gid === goalId && runState.get(rid) === 'RUNNING') return true
  }
  return false
}

export function getRunIdForGoal(goalId: string): string | undefined {
  for (const [rid, gid] of runToGoal) {
    if (gid === goalId) return rid
  }
  return undefined
}
