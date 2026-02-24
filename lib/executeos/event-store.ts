/**
 * Event Store: Canonical event storage with ordering, deduplication, and terminal event detection.
 * 
 * Rules:
 * - Events stored by eventId and createdAt
 * - Maintains stable sort by (createdAt, eventId) not arrival order
 * - Ignores duplicates
 * - If late event is older than last terminal event, store but do NOT roll state backward
 */

import type { TracedEvent } from './ui-event-tracing'

const TERMINAL_EVENT_KINDS = [
  'execution_completed',
  'execution_paused',
  'error',
  'FAILED',
  'NEEDS_YOU',
  'NEEDS_VERIFICATION',
  'COMPLETE_WITH_PROOF',
]

export interface EventStore {
  /** Map of eventId -> event for O(1) lookup */
  eventsById: Map<string, TracedEvent>
  /** Sorted array of events by (createdAt, eventId) */
  eventsSorted: TracedEvent[]
  /** Set of processed event IDs for deduplication */
  processedIds: Set<string>
  /** Latest terminal event if any */
  latestTerminalEvent: TracedEvent | null
}

export function createEventStore(): EventStore {
  return {
    eventsById: new Map(),
    eventsSorted: [],
    processedIds: new Set(),
    latestTerminalEvent: null,
  }
}

/**
 * Check if an event is terminal (marks end of execution)
 */
export function isTerminalEvent(event: TracedEvent): boolean {
  return TERMINAL_EVENT_KINDS.includes(event.kind) || !!(event.data as any)?.terminal
}

/**
 * Add events to store with deduplication and stable sorting
 */
export function addEvents(store: EventStore, events: TracedEvent[]): EventStore {
  const newEventsById = new Map(store.eventsById)
  const newProcessedIds = new Set(store.processedIds)
  const newEvents: TracedEvent[] = []
  let newLatestTerminal = store.latestTerminalEvent

  for (const event of events) {
    const eventId = event.id
    if (!eventId) continue

    // Skip duplicates
    if (newProcessedIds.has(eventId)) continue

    // If we have a terminal event and this event is older, still store it but don't update latestTerminal
    if (newLatestTerminal) {
      const eventTime = new Date(event.created_at).getTime()
      const terminalTime = new Date(newLatestTerminal.created_at).getTime()
      if (eventTime < terminalTime) {
        // Late event older than terminal - store but don't change latestTerminal
        newEventsById.set(eventId, event)
        newProcessedIds.add(eventId)
        newEvents.push(event)
        continue
      }
    }

    // Normal case: add event
    newEventsById.set(eventId, event)
    newProcessedIds.add(eventId)
    newEvents.push(event)

    // Update latest terminal if this is terminal and newer
    if (isTerminalEvent(event)) {
      if (!newLatestTerminal || new Date(event.created_at).getTime() > new Date(newLatestTerminal.created_at).getTime()) {
        newLatestTerminal = event
      }
    }
  }

  // Merge with existing sorted events and re-sort
  const allEvents = [...store.eventsSorted, ...newEvents]
  const sorted = allEvents.sort((a, b) => {
    const timeA = new Date(a.created_at).getTime()
    const timeB = new Date(b.created_at).getTime()
    if (timeA !== timeB) return timeA - timeB
    // Stable sort by ID if times are equal
    return (a.id || '').localeCompare(b.id || '')
  })

  return {
    eventsById: newEventsById,
    eventsSorted: sorted,
    processedIds: newProcessedIds,
    latestTerminalEvent: newLatestTerminal,
  }
}

/**
 * Get the latest terminal event
 */
export function getLatestTerminalEvent(store: EventStore): TracedEvent | null {
  return store.latestTerminalEvent
}

/**
 * Check if there's an active execution (has execution_started but no terminal event)
 */
export function hasActiveExecution(store: EventStore): boolean {
  const hasStarted = store.eventsSorted.some((e) => e.kind === 'execution_started')
  return hasStarted && !store.latestTerminalEvent
}

/**
 * Get the active runId from events
 */
export function getActiveRunId(store: EventStore): string | null {
  // Find the most recent execution_started event
  for (let i = store.eventsSorted.length - 1; i >= 0; i--) {
    const event = store.eventsSorted[i]
    if (event.kind === 'execution_started' && event.runId) {
      return event.runId
    }
  }
  // Fallback: check latest terminal event
  if (store.latestTerminalEvent?.runId) {
    return store.latestTerminalEvent.runId
  }
  return null
}

/**
 * Get the active goalId from events
 */
export function getActiveGoalId(store: EventStore): string | null {
  // Find the most recent execution_started event
  for (let i = store.eventsSorted.length - 1; i >= 0; i--) {
    const event = store.eventsSorted[i]
    if (event.kind === 'execution_started' && event.goalId) {
      return event.goalId
    }
  }
  // Fallback: check latest terminal event
  if (store.latestTerminalEvent?.goalId) {
    return store.latestTerminalEvent.goalId
  }
  return null
}
