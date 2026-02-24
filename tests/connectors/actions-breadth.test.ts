/**
 * Execution breadth — policy gating for new actions (Phase 7).
 * Degraded allows only non-destructive; assumed/must_rely/irreversible block all; no PII in detail.
 */

import { describe, it, expect, vi } from 'vitest'

describe('Execution policy gating (breadth)', () => {
  it('computeExecutionPlan blocks all when assumed', async () => {
    const { computeExecutionPlan } = await import('@/lib/execution/plan/plan-engine')
    const out = computeExecutionPlan({
      operational: {
        subject: { type: 'ticket', fingerprint: 'fp' },
        state: 'open',
        finality: 'soft',
        assumed: true,
        reliance: 'advisory',
        authority_stage: 'executed',
        effective_at: new Date().toISOString(),
        proof: {},
        canonical: false,
        truth_source: 'derived',
      } as any,
      guardianMode: 'normal',
      organizationId: 'org-1',
      connectionId: 'conn-1',
    })
    expect(out.plane).toBe('none')
    expect(out.reason).toBe('assumed_or_must_rely_or_irreversible')
  })

  it('computeExecutionPlan blocks all when must_rely', async () => {
    const { computeExecutionPlan } = await import('@/lib/execution/plan/plan-engine')
    const out = computeExecutionPlan({
      operational: {
        subject: { type: 'ticket', fingerprint: 'fp' },
        state: 'open',
        finality: 'soft',
        assumed: false,
        reliance: 'must_rely',
        authority_stage: 'executed',
        effective_at: new Date().toISOString(),
        proof: {},
        canonical: false,
        truth_source: 'derived',
      } as any,
      guardianMode: 'normal',
      organizationId: 'org-1',
      connectionId: 'conn-1',
    })
    expect(out.plane).toBe('none')
  })

  it('computeExecutionPlan blocks all when finality irreversible', async () => {
    const { computeExecutionPlan } = await import('@/lib/execution/plan/plan-engine')
    const out = computeExecutionPlan({
      operational: {
        subject: { type: 'ticket', fingerprint: 'fp' },
        state: 'closed',
        finality: 'irreversible',
        assumed: false,
        reliance: 'advisory',
        authority_stage: 'executed',
        effective_at: new Date().toISOString(),
        proof: {},
        canonical: false,
        truth_source: 'derived',
      } as any,
      guardianMode: 'normal',
      organizationId: 'org-1',
      connectionId: 'conn-1',
    })
    expect(out.plane).toBe('none')
  })

  it('degraded allows only non-destructive steps (comment allowed)', async () => {
    const { computeExecutionPlan } = await import('@/lib/execution/plan/plan-engine')
    const out = computeExecutionPlan({
      operational: {
        subject: { type: 'task', fingerprint: 'fp' },
        state: 'open',
        finality: 'soft',
        assumed: false,
        reliance: 'advisory',
        authority_stage: 'advisory',
        effective_at: new Date().toISOString(),
        proof: {},
        canonical: false,
        truth_source: 'derived',
      } as any,
      guardianMode: 'degraded',
      organizationId: 'org-1',
      connectionId: 'conn-1',
      desiredEffect: { actionKey: 'comment', payload: {} },
    })
    expect(out.plane).toBe('connectors')
    expect(out.steps.length).toBeGreaterThan(0)
  })

  it('degraded blocks destructive step (set_case_status)', async () => {
    const { computeExecutionPlan } = await import('@/lib/execution/plan/plan-engine')
    const out = computeExecutionPlan({
      operational: {
        subject: { type: 'task', fingerprint: 'fp' },
        state: 'open',
        finality: 'soft',
        assumed: false,
        reliance: 'advisory',
        authority_stage: 'advisory',
        effective_at: new Date().toISOString(),
        proof: {},
        canonical: false,
        truth_source: 'derived',
      } as any,
      guardianMode: 'degraded',
      organizationId: 'org-1',
      connectionId: 'conn-1',
      desiredEffect: { actionKey: 'set_case_status', payload: {} },
    })
    expect(out.plane).toBe('none')
    expect(out.reason).toBe('degraded_no_nondestructive')
  })

  it('sanitizeExecutionDetail strips PII and bounds length', async () => {
    const { sanitizeExecutionDetail } = await import('@/lib/execution/result-schema')
    const out = sanitizeExecutionDetail({
      reason: 'ok',
      email: 'user@example.com',
      longString: 'a'.repeat(1000),
      execution_event_id: 'ev-12345678-1234-1234-1234-123456789012',
    })
    expect(out.reason).toBe('ok')
    expect(JSON.stringify(out)).not.toMatch(/user@example\.com/)
    expect((out as any).longString?.length).toBeLessThanOrEqual(500)
    expect((out as any).execution_event_id).toBe('ev-12345678-1234-1234-1234-123456789012')
  })
})
