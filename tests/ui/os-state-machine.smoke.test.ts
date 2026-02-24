/**
 * OS state machine: deriveUiState returns correct status and CTA labels; CTAs map to correct routes.
 * CI-core.
 */

import { describe, it, expect } from 'vitest'
import { deriveUiState } from '@/lib/executeos/ui-state'

describe('OS state machine', () => {
  it('IDLE when no loading, no needsYou, no planMismatch, no approval', () => {
    const state = deriveUiState({
      events: [],
      goal: null,
      preference: 'execute',
    })
    expect(state.status).toBe('IDLE')
    expect(state.primaryCta.action).toBe('NONE')
  })

  it('PLANNING when loading', () => {
    const state = deriveUiState({
      events: [],
      goal: null,
      preference: 'execute',
      loading: true,
    })
    expect(state.status).toBe('PLANNING')
    expect(state.primaryCta.action).toBe('NONE')
  })

  it('NEEDS_YOU when needsYou is set, primary CTA is CONTINUE', () => {
    const state = deriveUiState({
      events: [],
      goal: null,
      preference: 'execute',
      needsYou: {
        reason: 'CAPTCHA',
        instructions: ['Complete the captcha'],
        runId: 'r1',
        goalId: 'g1',
      },
    })
    expect(state.status).toBe('NEEDS_YOU')
    expect(state.primaryCta.action).toBe('CONTINUE')
    expect(state.primaryCta.label).toBe('Continue')
    expect(state.secondaryCta?.action).toBe('STOP')
  })

  it('APPROVAL_REQUIRED when approvalRequired and intentEnvelope', () => {
    const state = deriveUiState({
      events: [],
      goal: null,
      preference: 'assist',
      approvalRequired: true,
      intentEnvelope: {
        userText: 'Send follow-up emails',
        source: 'chat_input',
        clientActionId: 'c1',
      },
    })
    expect(state.status).toBe('APPROVAL_REQUIRED')
    expect(state.primaryCta.action).toBe('APPROVE')
    expect(state.primaryCta.label).toBe('Approve & Execute')
    expect(state.secondaryCta?.action).toBe('EDIT_REQUEST')
  })

  it('CLARIFY_INTENT when planMismatch and not aligned', () => {
    const state = deriveUiState({
      events: [],
      goal: null,
      preference: 'execute',
      planMismatch: {
        goalId: 'g1',
        runId: 'r1',
        alignment: { aligned: false, suggestion: 'Pick an option.' },
        intentText: 'find a website',
        options: [{ id: 'replan', intentText: 'find a website', title: 'Replan' }],
      },
    })
    expect(state.status).toBe('CLARIFY_INTENT')
    expect(state.primaryCta.action).toBe('CLARIFY')
  })

  it('COMPLETED when terminalSnapshot with COMPLETE_WITH_PROOF', () => {
    const state = deriveUiState({
      events: [],
      goal: { id: 'g1' },
      preference: 'execute',
      terminalSnapshot: {
        runId: 'r1',
        goalId: 'g1',
        terminal: 'COMPLETE_WITH_PROOF',
        proofAnchorCount: 2,
      },
    })
    expect(state.status).toBe('COMPLETED')
  })

  it('EXECUTING when executing true and no needsYou', () => {
    const state = deriveUiState({
      events: [],
      goal: { id: 'g1' },
      preference: 'execute',
      executing: true,
      runId: 'r1',
    })
    expect(state.status).toBe('EXECUTING')
    expect(state.secondaryCta?.action).toBe('STOP')
  })

  it('CTA APPROVE payload includes intentEnvelope for correct API call', () => {
    const envelope = { userText: 'Do it', source: 'chat', clientActionId: 'x' }
    const state = deriveUiState({
      events: [],
      goal: null,
      preference: 'assist',
      approvalRequired: true,
      intentEnvelope: envelope,
    })
    expect(state.status).toBe('APPROVAL_REQUIRED')
    const payload = state.primaryCta.payload as { intentEnvelope: unknown }
    expect(payload.intentEnvelope).toEqual(envelope)
  })

  it('CTA CONTINUE payload includes runId and goalId for /api/execution/resume', () => {
    const state = deriveUiState({
      events: [],
      goal: null,
      preference: 'execute',
      needsYou: {
        reason: '2FA',
        instructions: ['Enter code'],
        runId: 'run-123',
        goalId: 'goal-456',
      },
    })
    expect(state.status).toBe('NEEDS_YOU')
    const payload = state.primaryCta.payload as { runId: string; goalId: string }
    expect(payload.runId).toBe('run-123')
    expect(payload.goalId).toBe('goal-456')
  })
})
