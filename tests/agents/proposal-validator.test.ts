/**
 * TAPL Proposal Validator — Hard rejection rules.
 */

import { describe, it, expect, vi } from 'vitest'
import { validateProposedPlan } from '@/lib/agents/proposal/proposal-validator'
import type { ProposedPlan, ProposalContext } from '@/lib/agents/proposal/types'

describe('proposal-validator', () => {
  const baseContext: ProposalContext = {
    orgId: 'org-1',
    subjectType: 'ticket',
    subjectFingerprint: 'fp-1',
    behaviorMode: 'assisted',
    attentionLevel: 'observe',
    operationalState: {
      subject: { type: 'ticket', fingerprint: 'fp-1' },
      state: 'pending',
      finality: 'soft',
      assumed: false,
      reliance: 'none',
      authority_stage: 'advisory',
      effective_at: new Date().toISOString(),
      proof: {},
      canonical: false,
      truth_source: 'authoritative',
    },
    intent: null,
    diffResult: null,
    bindings: undefined,
    availablePlanes: ['connectors', 'sidecar'],
    scopeAllowedPlanes: ['connectors', 'sidecar'],
    scopeBindings: [],
    guardianMode: 'normal',
    budgetsSummary: null,
    providerHealth: null,
    tabContextHash: null,
    expectedTabContextHash: null,
    connectionId: null,
    runtimeNodeAvailable: false,
  }

  const basePlan: ProposedPlan = {
    plane: 'connectors',
    steps: [
      {
        actionKey: 'repair_drift',
        payload: {},
        nonDestructiveOnly: false,
      },
    ],
    confidence: 0.8,
    rationaleCodes: ['repair_drift'],
    rejectionRiskCodes: [],
  }

  it('rejects plan with assumed operational state', async () => {
    const ctx = {
      ...baseContext,
      operationalState: {
        ...baseContext.operationalState!,
        assumed: true,
      },
    }
    const result = await validateProposedPlan(basePlan, ctx, new Set(['repair_drift']))
    expect(result.ok).toBe(false)
    expect(result.rejectionReasonCode).toBe('violates_contract_gate')
    expect(result.rejectionReasonStatement).toContain('cannot be changed')
  })

  it('rejects plan with must_rely operational state', async () => {
    const ctx = {
      ...baseContext,
      operationalState: {
        ...baseContext.operationalState!,
        reliance: 'must_rely',
      },
    }
    const result = await validateProposedPlan(basePlan, ctx, new Set(['repair_drift']))
    expect(result.ok).toBe(false)
    expect(result.rejectionReasonCode).toBe('violates_contract_gate')
  })

  it('rejects plan with irreversible operational state', async () => {
    const ctx = {
      ...baseContext,
      operationalState: {
        ...baseContext.operationalState!,
        finality: 'irreversible',
      },
    }
    const result = await validateProposedPlan(basePlan, ctx, new Set(['repair_drift']))
    expect(result.ok).toBe(false)
    expect(result.rejectionReasonCode).toBe('violates_contract_gate')
  })

  it('rejects plan when guardian halted', async () => {
    const ctx = { ...baseContext, guardianMode: 'halted' as const }
    const result = await validateProposedPlan(basePlan, ctx, new Set(['repair_drift']))
    expect(result.ok).toBe(false)
    expect(result.rejectionReasonCode).toBe('violates_guardian_gate')
  })

  it('rejects plan when guardian unsafe', async () => {
    const ctx = { ...baseContext, guardianMode: 'unsafe' as const }
    const result = await validateProposedPlan(basePlan, ctx, new Set(['repair_drift']))
    expect(result.ok).toBe(false)
    expect(result.rejectionReasonCode).toBe('violates_guardian_gate')
  })

  it('rejects plan exceeding step limit', async () => {
    const plan: ProposedPlan = {
      ...basePlan,
      steps: Array(31).fill({
        actionKey: 'comment',
        payload: {},
        nonDestructiveOnly: false,
      }),
    }
    const result = await validateProposedPlan(plan, baseContext, new Set(['comment']))
    expect(result.ok).toBe(false)
    expect(result.rejectionReasonCode).toBe('exceeds_step_limit')
  })

  it('rejects plan with disallowed action', async () => {
    const plan: ProposedPlan = {
      ...basePlan,
      steps: [
        {
          actionKey: 'delete',
          payload: {},
          nonDestructiveOnly: false,
        },
      ],
    }
    const result = await validateProposedPlan(plan, baseContext, new Set(['repair_drift'])) // delete not allowed
    expect(result.ok).toBe(false)
    expect(result.rejectionReasonCode).toBe('contains_disallowed_action')
  })

  it('rejects plan when plane not in scopeAllowedPlanes', async () => {
    const ctx = { ...baseContext, scopeAllowedPlanes: ['sidecar'] }
    const result = await validateProposedPlan(basePlan, ctx, new Set(['repair_drift']))
    expect(result.ok).toBe(false)
    expect(result.rejectionReasonCode).toBe('violates_scope')
  })

  it('rejects plan when budget near limit (not safe fallback)', async () => {
    const ctx = {
      ...baseContext,
      budgetsSummary: {
        current: 45,
        limit: 50,
        metric: 'sidecar_runs_per_hour',
        percentUsed: 0.9, // > 0.8
      },
    }
    const result = await validateProposedPlan(basePlan, ctx, new Set(['repair_drift']))
    expect(result.ok).toBe(false)
    expect(result.rejectionReasonCode).toBe('violates_budget')
  })

  it('allows safe fallback even when budget near limit', async () => {
    const ctx = {
      ...baseContext,
      budgetsSummary: {
        current: 45,
        limit: 50,
        metric: 'sidecar_runs_per_hour',
        percentUsed: 0.9,
      },
    }
    const safeFallbackPlan: ProposedPlan = {
      ...basePlan,
      steps: [
        {
          actionKey: 'comment',
          payload: {},
          nonDestructiveOnly: false,
        },
      ],
      rationaleCodes: ['safe_fallback'],
    }
    const result = await validateProposedPlan(safeFallbackPlan, ctx, new Set(['comment']))
    expect(result.ok).toBe(true) // Safe fallback allowed even with budget near limit
  })

  it('rejects plan with provider circuit breaker open', async () => {
    const ctx = {
      ...baseContext,
      providerHealth: [
        {
          provider: 'gmail',
          circuitBreakerOpen: true,
          needsReauth: false,
        },
      ],
    }
    const result = await validateProposedPlan(basePlan, ctx, new Set(['repair_drift']))
    expect(result.ok).toBe(false)
    expect(result.rejectionReasonCode).toBe('provider_unhealthy')
  })

  it('rejects plan with tab context mismatch', async () => {
    const ctx = {
      ...baseContext,
      plane: 'sidecar' as const,
      tabContextHash: 'hash-1',
      expectedTabContextHash: 'hash-2',
    }
    const sidecarPlan: ProposedPlan = {
      ...basePlan,
      plane: 'sidecar',
    }
    const result = await validateProposedPlan(sidecarPlan, ctx, new Set(['repair_drift']))
    expect(result.ok).toBe(false)
    expect(result.rejectionReasonCode).toBe('tab_context_mismatch')
  })

  it('rejects destructive actions in degraded mode', async () => {
    const ctx = { ...baseContext, guardianMode: 'degraded' as const }
    const destructivePlan: ProposedPlan = {
      ...basePlan,
      steps: [
        {
          actionKey: 'delete',
          payload: {},
          nonDestructiveOnly: false,
        },
      ],
    }
    const result = await validateProposedPlan(destructivePlan, ctx, new Set(['delete', 'comment']))
    expect(result.ok).toBe(false)
    expect(result.rejectionReasonCode).toBe('violates_guardian_gate')
  })

  it('allows non-destructive actions in degraded mode', async () => {
    const ctx = { ...baseContext, guardianMode: 'degraded' as const }
    const nonDestructivePlan: ProposedPlan = {
      ...basePlan,
      steps: [
        {
          actionKey: 'comment',
          payload: {},
          nonDestructiveOnly: true,
        },
      ],
    }
    const result = await validateProposedPlan(nonDestructivePlan, ctx, new Set(['comment']))
    expect(result.ok).toBe(true)
  })

  it('rejection statements are <= 140 chars and no forbidden words', async () => {
    const testCases = [
      { ctx: { ...baseContext, guardianMode: 'halted' as const }, code: 'violates_guardian_gate' },
      { ctx: { ...baseContext, operationalState: { ...baseContext.operationalState!, assumed: true } }, code: 'violates_contract_gate' },
      { ctx: { ...baseContext, scopeAllowedPlanes: [] }, code: 'violates_scope' },
    ]

    for (const { ctx, code } of testCases) {
      const result = await validateProposedPlan(basePlan, ctx, new Set(['repair_drift']))
      expect(result.ok).toBe(false)
      expect(result.rejectionReasonCode).toBe(code)
      if (result.rejectionReasonStatement) {
        expect(result.rejectionReasonStatement.length).toBeLessThanOrEqual(140)
        expect(result.rejectionReasonStatement).not.toMatch(/\b(?:AI|automated|workflow|agent|task)\b/i)
      }
    }
  })

  it('accepts valid plan', async () => {
    const result = await validateProposedPlan(basePlan, baseContext, new Set(['repair_drift']))
    expect(result.ok).toBe(true)
  })
})
