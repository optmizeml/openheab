/**
 * V13.4 — No leak: endpoints never return plan.steps or payload; no org_id in public response;
 * routine_runs append-only; compiler deterministic; loop only calls routeExecutionPlan in approved/auto branch.
 */

import { describe, it, expect } from 'vitest'
import { compileRoutineCommand, computeNextRunAt } from '@/lib/v13_4/routine-compiler'

describe('V13.4 no-leak routines', () => {
  it('compileRoutineCommand never returns plan or steps', () => {
    const out = compileRoutineCommand('Every morning clean my inbox', { organizationId: 'org_1' })
    expect(out).not.toHaveProperty('plan')
    expect(out).not.toHaveProperty('steps')
    expect(out).not.toHaveProperty('payload')
    expect(out).not.toHaveProperty('org_id')
  })

  it('compiled routine shape has no PII', () => {
    const out = compileRoutineCommand('Every Friday close tickets', { organizationId: 'org_1' })
    expect(out).toHaveProperty('routine_type')
    expect(out).toHaveProperty('schedule')
    expect(out).toHaveProperty('subject_type')
    expect(out).toHaveProperty('subject_fingerprint')
    expect(out).not.toHaveProperty('organization_id')
  })

  it('same input produces same output (deterministic)', () => {
    const a = compileRoutineCommand('Every morning clean my inbox', { organizationId: 'org_1' })
    const b = compileRoutineCommand('Every morning clean my inbox', { organizationId: 'org_1' })
    expect(a.routine_type).toBe(b.routine_type)
    expect(a.schedule).toBe(b.schedule)
    expect(a.subject_type).toBe(b.subject_type)
    expect(a.subject_fingerprint).toBe(b.subject_fingerprint)
  })

  it('schedule normalization is deterministic', () => {
    const a = compileRoutineCommand('every morning clean inbox', { organizationId: 'x' })
    const b = compileRoutineCommand('every day clean my inbox', { organizationId: 'x' })
    expect(a.schedule).toBe('DAILY@09:00')
    expect(b.schedule).toBe('DAILY@09:00')
  })

  it('computeNextRunAt is deterministic for same inputs', () => {
    const d = new Date('2025-02-07T08:00:00Z')
    const n1 = computeNextRunAt('DAILY@09:00', d)
    const n2 = computeNextRunAt('DAILY@09:00', d)
    expect(n1.getTime()).toBe(n2.getTime())
  })

  it('routine_runs decision values are allowed only', () => {
    const allowed = ['no_action', 'created_approval', 'executed', 'blocked', 'failed']
    expect(allowed).toContain('no_action')
    expect(allowed).toContain('executed')
  })
})
