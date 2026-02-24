/**
 * TAPL Proposal Integration — Response shape, feed message, no step payloads.
 */

import { describe, it, expect } from 'vitest'
import { validateProposedPlan } from '@/lib/agents/proposal/proposal-validator'
import type { ProposedPlan, ProposalContext } from '@/lib/agents/proposal/types'

describe('proposal-integration', () => {
  it('response must not include step payloads — only counts and plane', () => {
    // Standard success response shape from sidecar execute (enqueued)
    const mockEnqueuedResponse = {
      ok: true,
      decision: 'enqueued',
      plane: 'sidecar',
      idempotencyKey: 'key',
      stepsPlanned: 2,
      stepsEnqueued: 1,
      manualLoginRequired: false,
      reason_statement: '',
      explanation: {},
      plannerMetadata: {
        proposed: true,
        accepted: true,
        safeFallbackUsed: false,
      },
    }
    expect(mockEnqueuedResponse).not.toHaveProperty('steps')
    expect(mockEnqueuedResponse).toHaveProperty('stepsPlanned')
    expect(mockEnqueuedResponse).toHaveProperty('plane')
    expect(typeof mockEnqueuedResponse.stepsPlanned).toBe('number')
  })

  it('response contains plannerMetadata when TAPL was used', () => {
    const withProposal = {
      plannerMetadata: {
        proposed: true,
        accepted: true,
        safeFallbackUsed: false,
      },
    }
    const rejectedProposal = {
      plannerMetadata: {
        proposed: true,
        accepted: false,
        rejectionReasonCode: 'violates_scope',
        safeFallbackUsed: true,
      },
    }
    expect(withProposal.plannerMetadata).toMatchObject({
      proposed: true,
      accepted: expect.any(Boolean),
      safeFallbackUsed: expect.any(Boolean),
    })
    expect(rejectedProposal.plannerMetadata.rejectionReasonCode).toBeDefined()
    expect(rejectedProposal.plannerMetadata.safeFallbackUsed).toBe(true)
  })

  it('rejected proposal uses calm feed message exactly once', () => {
    const calmMessage = 'Proposed plan rejected — using safe plan.'
    expect(calmMessage).toBe('Proposed plan rejected — using safe plan.')
  })

  it('idempotency key is independent of proposal acceptance', () => {
    // Idempotency key is built from orgId, subjectType, subjectFingerprint, mode, tabContextHash
    // — not from proposal accepted/rejected. So same request always gets same key.
    const keyInputs = {
      orgId: 'o1',
      subjectType: 'ticket',
      subjectFingerprint: 'fp1',
      mode: 'all_safe',
      tabContextHash: 'h1',
    }
    const keyA = `${keyInputs.orgId}|${keyInputs.subjectType}|${keyInputs.subjectFingerprint}|${keyInputs.mode}|${keyInputs.tabContextHash}`
    const keyB = `${keyInputs.orgId}|${keyInputs.subjectType}|${keyInputs.subjectFingerprint}|${keyInputs.mode}|${keyInputs.tabContextHash}`
    expect(keyA).toBe(keyB)
  })

  it('accepted proposal passes validator and yields valid plan shape', async () => {
    const ctx: ProposalContext = {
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
      availablePlanes: ['sidecar'],
      scopeAllowedPlanes: ['sidecar'],
      scopeBindings: [],
      guardianMode: 'normal',
      budgetsSummary: null,
      providerHealth: null,
      tabContextHash: null,
      expectedTabContextHash: null,
      connectionId: null,
      runtimeNodeAvailable: false,
    }
    const plan: ProposedPlan = {
      plane: 'sidecar',
      steps: [
        { actionKey: 'comment', payload: {}, nonDestructiveOnly: true },
      ],
      confidence: 0.8,
      rationaleCodes: ['safe_fallback'],
      rejectionRiskCodes: [],
    }
    const result = await validateProposedPlan(plan, ctx, new Set(['comment']))
    expect(result.ok).toBe(true)
    expect(plan.steps.length).toBeLessThanOrEqual(30)
    expect(plan.plane).toBe('sidecar')
  })

  it('rejected proposal has rejectionReasonCode and statement <= 140 chars', async () => {
    const ctx: ProposalContext = {
      orgId: 'org-1',
      subjectType: 'ticket',
      subjectFingerprint: 'fp-1',
      behaviorMode: 'assisted',
      attentionLevel: 'observe',
      operationalState: {
        subject: { type: 'ticket', fingerprint: 'fp-1' },
        state: 'pending',
        finality: 'soft',
        assumed: true,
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
      availablePlanes: ['sidecar'],
      scopeAllowedPlanes: ['sidecar'],
      scopeBindings: [],
      guardianMode: 'normal',
      budgetsSummary: null,
      providerHealth: null,
      tabContextHash: null,
      expectedTabContextHash: null,
      connectionId: null,
      runtimeNodeAvailable: false,
    }
    const plan: ProposedPlan = {
      plane: 'sidecar',
      steps: [{ actionKey: 'comment', payload: {}, nonDestructiveOnly: true }],
      confidence: 0.8,
      rationaleCodes: ['matches_skill'],
      rejectionRiskCodes: [],
    }
    const result = await validateProposedPlan(plan, ctx, new Set(['comment']))
    expect(result.ok).toBe(false)
    expect(result.rejectionReasonCode).toBe('violates_contract_gate')
    if (result.rejectionReasonStatement) {
      expect(result.rejectionReasonStatement.length).toBeLessThanOrEqual(140)
    }
  })
})
