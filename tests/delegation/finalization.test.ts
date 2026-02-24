/**
 * MDCE — Completes when irreversible state reached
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

describe('delegation/finalization', () => {
  it('finalize when finality is irreversible', () => {
    const state: OperationalState = {
      subject: { type: 'ticket', fingerprint: 'fp1' },
      state: 'completed',
      finality: 'irreversible',
      assumed: false,
      reliance: 'none',
      authority_stage: 'advisory',
      effective_at: new Date().toISOString(),
      proof: {},
      canonical: false,
      truth_source: 'authoritative',
    }
    const r = evaluateDelegatedProgress(session, state, 'delegate', gatesOk)
    expect(r.decision).toBe('finalize')
    expect(r.reasonCode).toBe('canonical_irreversible')
  })

  it('finalize when canonical firm with execution_event_id', () => {
    const state: OperationalState = {
      subject: { type: 'ticket', fingerprint: 'fp1' },
      state: 'completed',
      finality: 'firm',
      assumed: false,
      reliance: 'none',
      authority_stage: 'advisory',
      effective_at: new Date().toISOString(),
      proof: { execution_event_id: 'ev-1' },
      canonical: true,
      truth_source: 'authoritative',
    }
    const r = evaluateDelegatedProgress(session, state, 'delegate', gatesOk)
    expect(r.decision).toBe('finalize')
    expect(r.reasonCode).toBe('canonical_firm')
  })

  it('does not finalize when soft and not canonical', () => {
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
    const r = evaluateDelegatedProgress(session, state, 'delegate', gatesOk)
    expect(r.decision).not.toBe('finalize')
    expect(r.decision).toBe('execute_next_step')
  })
})
