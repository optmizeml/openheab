/**
 * Server Snapshot: Polls server for latest run/task state as safety net.
 * 
 * Polling triggers:
 * - submitLock true AND no events for >2s OR
 * - streamStatus offline/reconnecting
 * 
 * Converts server response into synthetic events (tagged source="snapshot").
 * Those synthetic events must pass through the same event-store and UI model.
 */

import type { ServerSnapshot } from './ui-model'
import type { TracedEvent } from './ui-event-tracing'
import { normalizeEvent } from './ui-event-tracing'

export type { ServerSnapshot } from './ui-model'

/**
 * Fetch server snapshot for a goal/run
 */
export async function fetchServerSnapshot(goalId: string | null, runId: string | null): Promise<ServerSnapshot | null> {
  if (!goalId) return null

  try {
    // Try to get active run first
    const response = await fetch(`/api/goals/${goalId}/active-run`)
    if (!response.ok) return null

    const data = await response.json()
    const activeRunId = data.runId || runId

    if (!activeRunId) return null

    // Fetch run details
    const runResponse = await fetch(`/api/reliability/run/${activeRunId}`)
    if (!runResponse.ok) return null

    const runData = await runResponse.json()

    return {
      goalId,
      runId: activeRunId,
      status: runData.status || null,
      terminal: runData.terminal || null,
      needsYou: runData.needsYou || null,
      approvalRequired: runData.approvalRequired || false,
      planMismatch: runData.planMismatch || null,
      source: 'snapshot',
    }
  } catch (error) {
    console.warn('[ServerSnapshot] Failed to fetch:', error)
    return null
  }
}

/**
 * Convert server snapshot to synthetic events for event store
 */
export function snapshotToEvents(snapshot: ServerSnapshot): TracedEvent[] {
  const events: TracedEvent[] = []

  if (snapshot.runId && snapshot.goalId) {
    // If terminal, create execution_completed event
    if (snapshot.terminal) {
      events.push(
        normalizeEvent(
          {
            kind: 'execution_completed',
            data: {
              runId: snapshot.runId,
              goalId: snapshot.goalId,
              terminal: snapshot.terminal,
              source: 'snapshot',
            },
          },
          snapshot.runId,
          snapshot.goalId
        )
      )
    }

    // If needsYou, create user_input_requested event
    if (snapshot.needsYou) {
      events.push(
        normalizeEvent(
          {
            kind: 'user_input_requested',
            data: {
              ...snapshot.needsYou,
              source: 'snapshot',
            },
          },
          snapshot.runId,
          snapshot.goalId
        )
      )
    }

    // If approval required, create approval_required event
    if (snapshot.approvalRequired) {
      events.push(
        normalizeEvent(
          {
            kind: 'approval_required',
            data: {
              source: 'snapshot',
            },
          },
          snapshot.runId,
          snapshot.goalId
        )
      )
    }

    // If plan mismatch, create plan_mismatch event
    if (snapshot.planMismatch) {
      events.push(
        normalizeEvent(
          {
            kind: 'plan_mismatch',
            data: {
              ...snapshot.planMismatch,
              source: 'snapshot',
            },
          },
          snapshot.runId,
          snapshot.goalId
        )
      )
    }

    // If status is running and no terminal, create execution_started if not exists
    if (snapshot.status === 'running' && !snapshot.terminal) {
      events.push(
        normalizeEvent(
          {
            kind: 'execution_started',
            data: {
              runId: snapshot.runId,
              goalId: snapshot.goalId,
              source: 'snapshot',
            },
          },
          snapshot.runId,
          snapshot.goalId
        )
      )
    }
  }

  return events
}
