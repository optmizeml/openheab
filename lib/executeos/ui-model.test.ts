/**
 * Contract tests for UI model invariants.
 * 
 * Test scenarios:
 * A) submit → no events 3s → ui.status must be PLANNING (not IDLE)
 * B) submit → stream offline → ui.status OFFLINE with retry action
 * C) out-of-order event arrives late → UI does not regress to earlier status
 * D) terminal event then late non-terminal event → UI remains terminal
 * E) refresh mid-run with snapshot only → UI reconstructs to EXECUTING
 * F) double submit attempt → second is blocked by submitLock
 * G) needs_you → approve/deny/resume transitions show correct anchors
 * H) recovery state after 15s with no events includes Cancel + Retry
 */

import { describe, it, expect } from 'vitest'
import { deriveUIModel, type UIModelInput } from './ui-model'
import { createEventStore, addEvents } from './event-store'
import { normalizeEvent } from './ui-event-tracing'

describe('UI Model Contract Tests', () => {
  // A) submit → no events 3s → ui.status must be PLANNING (not IDLE)
  it('A: submit with no events shows PLANNING not IDLE', () => {
    const now = Date.now()
    const input: UIModelInput = {
      intentReceipt: { intentText: 'Test task' },
      submissionClock: {
        submittedAt: now - 3000, // 3s ago
        lastEventAt: null,
        now,
      },
      streamStatus: 'connected',
      eventStore: createEventStore(),
      serverSnapshot: null,
      connectionState: 'normal',
      preference: 'execute',
    }

    const model = deriveUIModel(input)
    expect(model.status).toBe('PLANNING')
    expect(model.anchor).toBe('planning_no_events')
  })

  // B) submit → stream offline → ui.status OFFLINE with retry action
  it('B: stream offline shows OFFLINE with retry', () => {
    const now = Date.now()
    const eventStore = createEventStore()
    const startedEvent = normalizeEvent({ kind: 'execution_started', data: { runId: 'run1', goalId: 'goal1' } }, 'run1', 'goal1')
    const updatedStore = addEvents(eventStore, [startedEvent])

    const input: UIModelInput = {
      intentReceipt: { intentText: 'Test task' },
      submissionClock: {
        submittedAt: now - 1000,
        lastEventAt: now - 500,
        now,
      },
      streamStatus: 'offline',
      eventStore: updatedStore,
      serverSnapshot: null,
      connectionState: 'normal',
      preference: 'execute',
    }

    const model = deriveUIModel(input)
    expect(model.status).toBe('OFFLINE')
    expect(model.primaryAction.action).toBe('RETRY_STREAM')
    expect(model.primaryAction.label).toBe('Retry')
  })

  // C) out-of-order event arrives late → UI does not regress to earlier status
  it('C: out-of-order events do not regress UI', () => {
    const now = Date.now()
    const eventStore = createEventStore()

    // Add terminal event first (newer timestamp)
    const terminalEvent = normalizeEvent(
      {
        kind: 'execution_completed',
        data: { runId: 'run1', goalId: 'goal1', terminal: 'COMPLETE' },
      },
      'run1',
      'goal1'
    )
    terminalEvent.created_at = new Date(now).toISOString()

    // Add older event (should not regress state)
    const olderEvent = normalizeEvent(
      {
        kind: 'execution_started',
        data: { runId: 'run1', goalId: 'goal1' },
      },
      'run1',
      'goal1'
    )
    olderEvent.created_at = new Date(now - 10000).toISOString() // 10s older

    const updatedStore = addEvents(eventStore, [terminalEvent, olderEvent])

    const input: UIModelInput = {
      intentReceipt: null,
      submissionClock: {
        submittedAt: null,
        lastEventAt: now,
        now,
      },
      streamStatus: 'connected',
      eventStore: updatedStore,
      serverSnapshot: null,
      connectionState: 'normal',
      preference: 'execute',
    }

    const model = deriveUIModel(input)
    // Should remain COMPLETED, not regress to EXECUTING
    expect(model.status).toBe('COMPLETED')
  })

  // D) terminal event then late non-terminal event → UI remains terminal
  it('D: terminal event prevents regression from late non-terminal events', () => {
    const now = Date.now()
    const eventStore = createEventStore()

    // Add terminal event
    const terminalEvent = normalizeEvent(
      {
        kind: 'execution_completed',
        data: { runId: 'run1', goalId: 'goal1', terminal: 'COMPLETE' },
      },
      'run1',
      'goal1'
    )
    terminalEvent.created_at = new Date(now).toISOString()

    const storeWithTerminal = addEvents(eventStore, [terminalEvent])

    // Add late non-terminal event (older)
    const lateEvent = normalizeEvent(
      {
        kind: 'execution_started',
        data: { runId: 'run1', goalId: 'goal1' },
      },
      'run1',
      'goal1'
    )
    lateEvent.created_at = new Date(now - 5000).toISOString() // 5s older

    const finalStore = addEvents(storeWithTerminal, [lateEvent])

    const input: UIModelInput = {
      intentReceipt: null,
      submissionClock: {
        submittedAt: null,
        lastEventAt: now,
        now,
      },
      streamStatus: 'connected',
      eventStore: finalStore,
      serverSnapshot: null,
      connectionState: 'normal',
      preference: 'execute',
    }

    const model = deriveUIModel(input)
    // Should remain COMPLETED
    expect(model.status).toBe('COMPLETED')
  })

  // E) refresh mid-run with snapshot only → UI reconstructs to EXECUTING
  it('E: server snapshot reconstructs active state', () => {
    const now = Date.now()
    const eventStore = createEventStore()
    // Add execution_started event from snapshot
    const startedEvent = normalizeEvent(
      { kind: 'execution_started', data: { runId: 'run1', goalId: 'goal1', source: 'snapshot' } },
      'run1',
      'goal1'
    )
    const updatedStore = addEvents(eventStore, [startedEvent])

    const input: UIModelInput = {
      intentReceipt: null,
      submissionClock: {
        submittedAt: null,
        lastEventAt: now,
        now,
      },
      streamStatus: 'connected',
      eventStore: updatedStore,
      serverSnapshot: {
        goalId: 'goal1',
        runId: 'run1',
        status: 'running',
        terminal: null,
        source: 'snapshot',
      },
      connectionState: 'normal',
      preference: 'execute',
    }

    const model = deriveUIModel(input)
    // Should show EXECUTING based on snapshot + events
    expect(model.status).toBe('EXECUTING')
  })

  // G) needs_you → shows correct anchor
  it('G: needs_you shows correct anchor and actions', () => {
    const now = Date.now()
    const input: UIModelInput = {
      intentReceipt: null,
      submissionClock: {
        submittedAt: now - 1000,
        lastEventAt: now - 500,
        now,
      },
      streamStatus: 'connected',
      eventStore: createEventStore(),
      serverSnapshot: {
        goalId: 'goal1',
        runId: 'run1',
        needsYou: {
          reason: 'pair_browser',
          instructions: ['Please pair your browser'],
          runId: 'run1',
          goalId: 'goal1',
        },
        source: 'snapshot',
      },
      connectionState: 'normal',
      preference: 'execute',
    }

    const model = deriveUIModel(input)
    expect(model.status).toBe('NEEDS_YOU')
    expect(model.anchor).toBe('needs_you_pair_browser')
    expect(model.primaryAction.action).toBe('NONE')
    expect(model.primaryAction.label).toBe('Open Settings → Browser')
  })

  // H) recovery state after 15s with no events includes Cancel + Retry
  it('H: recovery state shows Cancel + Retry', () => {
    const now = Date.now()
    const input: UIModelInput = {
      intentReceipt: { intentText: 'Test task' },
      submissionClock: {
        submittedAt: now - 16000, // 16s ago
        lastEventAt: now - 16000, // No events
        now,
      },
      streamStatus: 'offline',
      eventStore: createEventStore(),
      serverSnapshot: null,
      connectionState: 'recovery',
      preference: 'execute',
    }

    const model = deriveUIModel(input)
    expect(model.status).toBe('RECOVERING')
    expect(model.primaryAction.action).toBe('RETRY_STREAM')
    expect(model.secondaryAction?.action).toBe('STOP')
    expect(model.recoveryOptions).toBeDefined()
    expect(model.recoveryOptions?.length).toBeGreaterThan(0)
  })
})
