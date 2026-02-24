/**
 * MDCE — observe/assist/rely/delegate behaviors differ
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
  attention_level_snapshot: 'observe',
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

describe('delegation/attention-level', () => {
  it('observe → no delegated execution (no_action)', () => {
    const r = evaluateDelegatedProgress(
      { ...session, attention_level_snapshot: 'observe' },
      state,
      'observe',
      gatesOk
    )
    expect(r.decision).toBe('no_action')
    expect(r.reasonCode).toBe('attention_observe')
  })

  it('assist → check_later only (no execute)', () => {
    const r = evaluateDelegatedProgress(
      { ...session, attention_level_snapshot: 'assist' },
      state,
      'assist',
      gatesOk
    )
    expect(r.decision).toBe('check_later')
    expect(r.reasonCode).toBe('attention_assist_checks_only')
    expect(r.nextCheckAt).toBeDefined()
  })

  it('rely → execute_next_step when gates ok', () => {
    const r = evaluateDelegatedProgress(
      { ...session, attention_level_snapshot: 'rely' },
      state,
      'rely',
      gatesOk
    )
    expect(r.decision).toBe('execute_next_step')
  })

  it('delegate → execute_next_step when gates ok', () => {
    const r = evaluateDelegatedProgress(
      { ...session, attention_level_snapshot: 'delegate' },
      state,
      'delegate',
      gatesOk
    )
    expect(r.decision).toBe('execute_next_step')
  })
})
