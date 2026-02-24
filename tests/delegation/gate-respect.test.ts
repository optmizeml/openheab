/**
 * MDCE — Every gate blocks execution when violated
 */

import { describe, it, expect } from 'vitest'
import { evaluateDelegatedProgress } from '@/lib/delegation/progress-evaluator'
import type { DelegatedCompletionSessionRow } from '@/lib/delegation/types'
import type { OperationalState } from '@/lib/standard/state-primitive'

const session: DelegatedCompletionSessionRow = {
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

const state: OperationalState = {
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
}

describe('delegation/gate-respect', () => {
  it('guardian gate blocks execute_next_step', () => {
    const r = evaluateDelegatedProgress(session, state, 'delegate', {
      contractOk: true,
      guardianOk: false,
      safeModeAllows: true,
      scopesAllow: true,
      budgetAllows: true,
      sloAllows: true,
      circuitBreakerClosed: true,
      killSwitchOk: true,
    })
    expect(r.decision).not.toBe('execute_next_step')
    expect(['check_later', 'block_permanently']).toContain(r.decision)
  })

  it('budget gate blocks execute_next_step', () => {
    const r = evaluateDelegatedProgress(session, state, 'delegate', {
      contractOk: true,
      guardianOk: true,
      safeModeAllows: true,
      scopesAllow: true,
      budgetAllows: false,
      sloAllows: true,
      circuitBreakerClosed: true,
      killSwitchOk: true,
    })
    expect(r.decision).not.toBe('execute_next_step')
  })

  it('SLO gate blocks execute_next_step', () => {
    const r = evaluateDelegatedProgress(session, state, 'delegate', {
      contractOk: true,
      guardianOk: true,
      safeModeAllows: true,
      scopesAllow: true,
      budgetAllows: true,
      sloAllows: false,
      circuitBreakerClosed: true,
      killSwitchOk: true,
    })
    expect(r.decision).not.toBe('execute_next_step')
  })

  it('circuit breaker blocks execute_next_step', () => {
    const r = evaluateDelegatedProgress(session, state, 'delegate', {
      contractOk: true,
      guardianOk: true,
      safeModeAllows: true,
      scopesAllow: true,
      budgetAllows: true,
      sloAllows: true,
      circuitBreakerClosed: false,
      killSwitchOk: true,
    })
    expect(r.decision).not.toBe('execute_next_step')
  })

  it('kill switch blocks execute_next_step', () => {
    const r = evaluateDelegatedProgress(session, state, 'delegate', {
      contractOk: true,
      guardianOk: true,
      safeModeAllows: true,
      scopesAllow: true,
      budgetAllows: true,
      sloAllows: true,
      circuitBreakerClosed: true,
      killSwitchOk: false,
    })
    expect(r.decision).not.toBe('execute_next_step')
  })

  it('scope gate blocks execute_next_step', () => {
    const r = evaluateDelegatedProgress(session, state, 'delegate', {
      contractOk: true,
      guardianOk: true,
      safeModeAllows: true,
      scopesAllow: false,
      budgetAllows: true,
      sloAllows: true,
      circuitBreakerClosed: true,
      killSwitchOk: true,
    })
    expect(r.decision).toBe('block_permanently')
  })
})
