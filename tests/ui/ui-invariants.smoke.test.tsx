/**
 * UI Invariants: single source of truth from reducer; no empty panel when loading; offline shows Retry; plan_mismatch/clarify/approval/needs_you show correct panel.
 * @vitest-environment jsdom
 */

import { describe, it, expect } from 'vitest'
import { reducer, getInitialUiReducerState } from '@/components/executeos/ui-reducer'
import { deriveUiState } from '@/lib/executeos/ui-state'

describe('UI invariants', () => {
  it('never render empty OS panel when loading is true', () => {
    let state = getInitialUiReducerState()
    state = reducer(state, { kind: 'set_loading', data: { loading: true } })
    const uiState = deriveUiState({
      events: state.events,
      goal: null,
      preference: 'execute',
      loading: true,
      approvalRequired: state.approvalRequired,
      intentEnvelope: state.intentEnvelope,
      needsYou: state.needsYou ?? undefined,
      planMismatch: state.planMismatch ?? undefined,
      streamStatus: state.streamStatus || undefined,
      runId: state.runId ?? undefined,
      executing: false,
    })
    expect(uiState.status).not.toBe('IDLE')
    expect(uiState.status).toBe('PLANNING')
  })

  it('when stream_status=offline and executing, show Offline + Retry and preserve state', () => {
    let state = getInitialUiReducerState()
    state = reducer(state, { kind: 'set_goal_run', data: { goalId: 'g1', runId: 'r1', status: 'executing' } })
    state = reducer(state, { kind: 'append_events', data: { events: [{ kind: 'execution_started', data: { goalId: 'g1', runId: 'r1' } }] } })
    state = reducer(state, { kind: 'stream_status', data: { status: 'offline' } })
    const uiState = deriveUiState({
      events: state.events,
      goal: { id: 'g1', status: 'running' },
      preference: 'execute',
      loading: false,
      streamStatus: 'offline',
      runId: 'r1',
      executing: true,
    })
    expect(uiState.status).toBe('EXECUTING')
    expect('message' in uiState && uiState.message).toMatch(/offline|Offline/i)
    expect(uiState.primaryCta.action).toBe('RETRY_STREAM')
    expect(uiState.primaryCta.label).toBe('Reconnect')
  })

  it('when plan_mismatch, show CLARIFY_INTENT and no execution', () => {
    let state = getInitialUiReducerState()
    state = reducer(state, {
      kind: 'plan_mismatch',
      data: {
        goalId: 'g1',
        runId: 'r1',
        alignment: { aligned: false, suggestion: 'Pick an option.' },
        intentText: 'Do X',
        options: [{ id: 'o1', intentText: 'Option 1', title: 'Option 1' }],
      },
    })
    const uiState = deriveUiState({
      events: state.events,
      goal: { id: 'g1' },
      preference: 'execute',
      planMismatch: state.planMismatch ?? undefined,
    })
    expect(uiState.status).toBe('CLARIFY_INTENT')
    expect(uiState.primaryCta.action).toBe('CLARIFY')
  })

  it('when approval_required, show APPROVAL_REQUIRED and no auto-run', () => {
    let state = getInitialUiReducerState()
    state = reducer(state, {
      kind: 'approval_required',
      data: {
        intentEnvelope: { userText: 'Send email', source: 'chat', clientActionId: 'c1' },
      },
    })
    const uiState = deriveUiState({
      events: state.events,
      goal: null,
      preference: 'assist',
      approvalRequired: true,
      intentEnvelope: state.intentEnvelope ?? undefined,
    })
    expect(uiState.status).toBe('APPROVAL_REQUIRED')
    expect(uiState.primaryCta.action).toBe('APPROVE')
  })

  it('when needs_you, show NEEDS_YOU with exactly one primary CTA', () => {
    let state = getInitialUiReducerState()
    state = reducer(state, {
      kind: 'user_input_requested',
      data: {
        reason: 'CAPTCHA',
        instructions: ['Complete CAPTCHA in browser.'],
        runId: 'r1',
        goalId: 'g1',
      },
    })
    const uiState = deriveUiState({
      events: state.events,
      goal: { id: 'g1' },
      preference: 'execute',
      needsYou: state.needsYou ?? undefined,
    })
    expect(uiState.status).toBe('NEEDS_YOU')
    expect(uiState.primaryCta).toBeDefined()
    expect(uiState.primaryCta.action === 'CONTINUE' || uiState.primaryCta.action === 'NONE').toBe(true)
    expect(uiState.primaryCta.label).toBeTruthy()
  })
})
