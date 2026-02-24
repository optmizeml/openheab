/**
 * MDCE — Session lifecycle: creation, pause, block, complete transitions
 */

import { describe, it, expect } from 'vitest'
import { evaluateDelegatedProgress } from '@/lib/delegation/progress-evaluator'
import type { DelegatedCompletionSessionRow } from '@/lib/delegation/types'
import type { OperationalState } from '@/lib/standard/state-primitive'

const baseSession: DelegatedCompletionSessionRow = {
  id: 's1',
  organization_id: 'org1',
  subject_type: 'ticket',
  subject_fingerprint: 'fp1',
  intent_id: null,
  status: 'active',
  attention_level_snapshot: 'delegate',
  last_progress_at: null,
  next_check_at: new Date().toISOString(),
  completion_goal_state: 'completed',
  max_lifetime_hours: 72,
  created_at: new Date(Date.now() - 1000).toISOString(),
  updated_at: new Date().toISOString(),
}

const gatesOk = {
  contractOk: true,
  guardianOk: true,
  safeModeAllows: true,
  scopesAllow: true,
  budgetAllows: true,
  sloAllows: true,
  circuitBreakerClosed: true,
  killSwitchOk: true,
}

function opState(overrides: Partial<OperationalState> = {}): OperationalState {
  return {
    subject: { type: 'ticket', fingerprint: 'fp1' },
    state: 'pending',
    finality: 'soft',
    assumed: false,
    reliance: 'none',
    authority_stage: 'advisory',
    effective_at: new Date().toISOString(),
    proof: {},
    canonical: false,
    truth_source: 'authoritative',
    ...overrides,
  }
}

describe('delegation/session-lifecycle', () => {
  it('finalize when state is irreversible', () => {
    const state = opState({ finality: 'irreversible' })
    const r = evaluateDelegatedProgress(baseSession, state, 'delegate', gatesOk)
    expect(r.decision).toBe('finalize')
    expect(r.reasonCode).toBe('canonical_irreversible')
  })

  it('finalize when canonical firm with proof', () => {
    const state = opState({
      finality: 'firm',
      canonical: true,
      proof: { execution_event_id: 'ev1' },
    })
    const r = evaluateDelegatedProgress(baseSession, state, 'delegate', gatesOk)
    expect(r.decision).toBe('finalize')
    expect(r.reasonCode).toBe('canonical_firm')
  })

  it('block_permanently when assumed', () => {
    const state = opState({ assumed: true })
    const r = evaluateDelegatedProgress(baseSession, state, 'delegate', gatesOk)
    expect(r.decision).toBe('block_permanently')
    expect(r.reasonCode).toBe('assumed')
  })

  it('check_later when must_rely', () => {
    const state = opState({ reliance: 'must_rely' })
    const r = evaluateDelegatedProgress(baseSession, state, 'delegate', gatesOk)
    expect(r.decision).toBe('check_later')
    expect(r.reasonCode).toBe('waiting_external_confirmation')
    expect(r.nextCheckAt).toBeDefined()
  })

  it('block_permanently when contract gate fails', () => {
    const state = opState()
    const r = evaluateDelegatedProgress(baseSession, state, 'delegate', {
      ...gatesOk,
      contractOk: false,
    })
    expect(r.decision).toBe('block_permanently')
    expect(r.reasonCode).toBe('gate_violation')
  })

  it('block_permanently when scope gate fails', () => {
    const r = evaluateDelegatedProgress(baseSession, opState(), 'delegate', {
      ...gatesOk,
      scopesAllow: false,
    })
    expect(r.decision).toBe('block_permanently')
    expect(r.reasonCode).toBe('gate_violation')
  })

  it('check_later when guardian temporarily blocks', () => {
    const r = evaluateDelegatedProgress(baseSession, opState(), 'delegate', {
      ...gatesOk,
      guardianOk: false,
    })
    expect(r.decision).toBe('check_later')
    expect(r.reasonCode).toBe('gates_temporarily_block')
  })

  it('execute_next_step when rely and gates ok', () => {
    const r = evaluateDelegatedProgress(baseSession, opState(), 'rely', gatesOk)
    expect(r.decision).toBe('execute_next_step')
    expect(r.reasonCode).toBe('gates_ok')
  })

  it('execute_next_step when delegate and gates ok', () => {
    const r = evaluateDelegatedProgress(baseSession, opState(), 'delegate', gatesOk)
    expect(r.decision).toBe('execute_next_step')
  })
})
