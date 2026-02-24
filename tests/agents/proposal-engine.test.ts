/**
 * TAPL Proposal Engine — Deterministic plan proposals.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { proposePlans } from '@/lib/agents/proposal/proposal-engine'
import type { ProposalContext } from '@/lib/agents/proposal/types'
import type { SupabaseClient } from '@supabase/supabase-js'

const mockSupabase = {} as SupabaseClient

describe('proposal-engine', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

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
    scopeBindings: [
      {
        scopeId: 'scope-1',
        enabled: true,
        allowedPlanes: ['connectors'],
        allowedActionKeys: ['repair_drift', 'comment'],
      },
    ],
    guardianMode: 'normal',
    budgetsSummary: null,
    providerHealth: null,
    tabContextHash: null,
    expectedTabContextHash: null,
    connectionId: 'conn-1',
    runtimeNodeAvailable: false,
  }

  it('always includes safe fallback proposal', async () => {
    const proposals = await proposePlans(baseContext, mockSupabase)
    expect(proposals.length).toBeGreaterThan(0)
    const safeFallback = proposals.find((p) => p.rationaleCodes.includes('safe_fallback'))
    expect(safeFallback).toBeDefined()
    expect(safeFallback?.steps.length).toBeLessThanOrEqual(3)
    expect(safeFallback?.steps.every((s) => ['comment', 'note', 'message', 'attach_reference', 'repair_drift'].includes(s.actionKey))).toBe(true)
  })

  it('returns only safe fallback when no operational state', async () => {
    const ctx = { ...baseContext, operationalState: null }
    const proposals = await proposePlans(ctx, mockSupabase)
    expect(proposals.length).toBe(1)
    expect(proposals[0].rationaleCodes).toContain('safe_fallback')
  })

  it('returns only safe fallback when guardian halted', async () => {
    const ctx = { ...baseContext, guardianMode: 'halted' as const }
    const proposals = await proposePlans(ctx, mockSupabase)
    expect(proposals.length).toBe(1)
    expect(proposals[0].rationaleCodes).toContain('safe_fallback')
  })

  it('returns only safe fallback when guardian unsafe', async () => {
    const ctx = { ...baseContext, guardianMode: 'unsafe' as const }
    const proposals = await proposePlans(ctx, mockSupabase)
    expect(proposals.length).toBe(1)
    expect(proposals[0].rationaleCodes).toContain('safe_fallback')
  })

  it('proposals are deterministic (same inputs produce same outputs)', async () => {
    const proposals1 = await proposePlans(baseContext, mockSupabase)
    const proposals2 = await proposePlans(baseContext, mockSupabase)
    expect(proposals1.length).toBe(proposals2.length)
    // Same number of proposals with same rationale codes
    const codes1 = proposals1.map((p) => p.rationaleCodes.sort().join(','))
    const codes2 = proposals2.map((p) => p.rationaleCodes.sort().join(','))
    expect(codes1.sort()).toEqual(codes2.sort())
  })

  it('safe fallback has non-destructive actions only', async () => {
    const proposals = await proposePlans(baseContext, mockSupabase)
    const safeFallback = proposals.find((p) => p.rationaleCodes.includes('safe_fallback'))
    expect(safeFallback).toBeDefined()
    const destructiveActions = ['delete', 'remove', 'cancel', 'revoke', 'payment', 'transfer']
    const hasDestructive = safeFallback!.steps.some((step) =>
      destructiveActions.some((d) => step.actionKey.includes(d))
    )
    expect(hasDestructive).toBe(false)
  })

  it('proposals sorted by confidence (highest first)', async () => {
    const proposals = await proposePlans(baseContext, mockSupabase)
    if (proposals.length > 1) {
      for (let i = 0; i < proposals.length - 1; i++) {
        expect(proposals[i].confidence).toBeGreaterThanOrEqual(proposals[i + 1].confidence)
      }
    }
  })
})
