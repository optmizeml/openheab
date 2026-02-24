/**
 * Trust Kernel Tests
 * 
 * Verifies that the Trust Kernel correctly gates execution based on:
 * - Contract gates (assumed/must_rely/irreversible)
 * - Guardian gates (unsafe/halted/degraded)
 * - Kill switch gates (global/org)
 * - Budget gates
 * - Circuit breaker gates
 * - SLO gates
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { evaluateExecutionContract } from '@/lib/kernel/trust-kernel'
import type { OperationalState } from '@/lib/standard/state-primitive'
import { createServiceClient } from '@/lib/supabase/service'

// Mock dependencies
vi.mock('@/lib/guardian/mode', () => ({
  getSystemProtocolMode: vi.fn(() => Promise.resolve({ mode: 'normal' })),
}))

vi.mock('@/lib/execution/kill-switch', () => ({
  checkExecutionStatus: vi.fn(() => Promise.resolve({ allowed: true })),
}))

vi.mock('@/lib/execution/budgets', () => ({
  checkBudgetExceeded: vi.fn(() => Promise.resolve({ exceeded: false, current: 0, limit: 100 })),
}))

vi.mock('@/lib/execution/circuit-breaker', () => ({
  shouldBlock: vi.fn(() => Promise.resolve({ blocked: false, state: 'closed', failureCount5m: 0 })),
}))

vi.mock('@/lib/execution/slo', () => ({
  isExecutionWithinSLO: vi.fn(() => Promise.resolve(true)),
}))

describe('Trust Kernel', () => {
  const orgId = '00000000-0000-0000-0000-000000000001'
  const supabase = createServiceClient()

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Contract Gates', () => {
    it('blocks execution when assumed=true', async () => {
      const operational: OperationalState = {
        subject: { type: 'invoice', fingerprint: 'inv-123' },
        state: 'pending',
        assumed: true,
        reliance: 'verified',
        finality: 'reversible',
        authority_stage: 'settled',
        effective_at: new Date().toISOString(),
        proof: {},
        canonical: false,
        truth_source: 'synthetic',
      }

      const result = await evaluateExecutionContract(supabase, {
        organizationId: orgId,
        operationalState: operational,
      })

      expect(result.allowed).toBe(false)
      expect(result.decisionCode).toBe('skipped_by_contract')
      expect(result.reasonCode).toBe('assumed')
    })

    it('blocks execution when reliance=must_rely', async () => {
      const operational: OperationalState = {
        subject: { type: 'invoice', fingerprint: 'inv-123' },
        state: 'pending',
        assumed: false,
        reliance: 'must_rely',
        finality: 'reversible',
        authority_stage: 'settled',
        effective_at: new Date().toISOString(),
        proof: {},
        canonical: false,
        truth_source: 'synthetic',
      }

      const result = await evaluateExecutionContract(supabase, {
        organizationId: orgId,
        operationalState: operational,
      })

      expect(result.allowed).toBe(false)
      expect(result.decisionCode).toBe('skipped_by_contract')
      expect(result.reasonCode).toBe('must_rely')
    })

    it('blocks execution when finality=irreversible', async () => {
      const operational: OperationalState = {
        subject: { type: 'invoice', fingerprint: 'inv-123' },
        state: 'completed',
        assumed: false,
        reliance: 'verified',
        finality: 'irreversible',
        authority_stage: 'settled',
        effective_at: new Date().toISOString(),
        proof: {},
        canonical: true,
        truth_source: 'settled',
      }

      const result = await evaluateExecutionContract(supabase, {
        organizationId: orgId,
        operationalState: operational,
      })

      expect(result.allowed).toBe(false)
      expect(result.decisionCode).toBe('skipped_by_contract')
      expect(result.reasonCode).toBe('irreversible')
    })

    it('allows execution when contract gates pass', async () => {
      const operational: OperationalState = {
        subject: { type: 'invoice', fingerprint: 'inv-123' },
        state: 'pending',
        assumed: false,
        reliance: 'verified',
        finality: 'reversible',
        authority_stage: 'settled',
        effective_at: new Date().toISOString(),
        proof: {},
        canonical: false,
        truth_source: 'synthetic',
      }

      const result = await evaluateExecutionContract(supabase, {
        organizationId: orgId,
        operationalState: operational,
      })

      expect(result.allowed).toBe(true)
      expect(result.decisionCode).toBe('allowed_full')
    })
  })

  describe('Guardian Gates', () => {
    it('blocks execution when guardian mode is halted', async () => {
      const { getSystemProtocolMode } = await import('@/lib/guardian/mode')
      vi.mocked(getSystemProtocolMode).mockResolvedValueOnce({ mode: 'halted' })

      const result = await evaluateExecutionContract(supabase, {
        organizationId: orgId,
        operationalState: null,
      })

      expect(result.allowed).toBe(false)
      expect(result.decisionCode).toBe('blocked_guardian')
      expect(result.reasonCode).toBe('guardian_halted')
    })

    it('blocks execution when guardian mode is unsafe', async () => {
      const { getSystemProtocolMode } = await import('@/lib/guardian/mode')
      vi.mocked(getSystemProtocolMode).mockResolvedValueOnce({ mode: 'unsafe' })

      const result = await evaluateExecutionContract(supabase, {
        organizationId: orgId,
        operationalState: null,
      })

      expect(result.allowed).toBe(false)
      expect(result.decisionCode).toBe('blocked_guardian')
      expect(result.reasonCode).toBe('guardian_unsafe')
    })

    it('returns allowed_non_destructive when guardian mode is degraded', async () => {
      const { getSystemProtocolMode } = await import('@/lib/guardian/mode')
      vi.mocked(getSystemProtocolMode).mockResolvedValueOnce({ mode: 'degraded' })

      const result = await evaluateExecutionContract(supabase, {
        organizationId: orgId,
        operationalState: null,
      })

      expect(result.allowed).toBe(true)
      expect(result.decisionCode).toBe('allowed_non_destructive')
      expect(result.nonDestructiveOnly).toBe(true)
      expect(result.guardianMode).toBe('degraded')
    })
  })

  describe('Kill Switch Gates', () => {
    it('blocks execution when kill switch is enabled globally', async () => {
      const { checkExecutionStatus } = await import('@/lib/execution/kill-switch')
      vi.mocked(checkExecutionStatus).mockResolvedValueOnce({
        allowed: false,
        reasonCode: 'GLOBAL_DISABLED',
      })

      const result = await evaluateExecutionContract(supabase, {
        organizationId: orgId,
        operationalState: null,
      })

      expect(result.allowed).toBe(false)
      expect(result.decisionCode).toBe('blocked_guardian')
      expect(result.reasonCode).toBe('GLOBAL_DISABLED')
    })

    it('blocks execution when kill switch is enabled for org', async () => {
      const { checkExecutionStatus } = await import('@/lib/execution/kill-switch')
      vi.mocked(checkExecutionStatus).mockResolvedValueOnce({
        allowed: false,
        reasonCode: 'INCIDENT',
      })

      const result = await evaluateExecutionContract(supabase, {
        organizationId: orgId,
        operationalState: null,
      })

      expect(result.allowed).toBe(false)
      expect(result.decisionCode).toBe('blocked_guardian')
      expect(result.reasonCode).toBe('INCIDENT')
    })
  })

  describe('Budget Gates', () => {
    it('blocks execution when budget is exceeded', async () => {
      const { checkBudgetExceeded } = await import('@/lib/execution/budgets')
      vi.mocked(checkBudgetExceeded).mockResolvedValueOnce({
        exceeded: true,
        current: 100,
        limit: 50,
      })

      const result = await evaluateExecutionContract(supabase, {
        organizationId: orgId,
        operationalState: null,
        budgetMetric: 'actions_per_hour',
      })

      expect(result.allowed).toBe(false)
      expect(result.decisionCode).toBe('blocked_budget')
    })

    it('allows full execution when budget not exceeded and guardian normal', async () => {
      const { checkBudgetExceeded } = await import('@/lib/execution/budgets')
      vi.mocked(checkBudgetExceeded).mockResolvedValueOnce({
        exceeded: false,
        current: 10,
        limit: 50,
      })

      const result = await evaluateExecutionContract(supabase, {
        organizationId: orgId,
        operationalState: null,
        budgetMetric: 'actions_per_hour',
      })

      expect(result.allowed).toBe(true)
    })
  })

  describe('Circuit Breaker Gates', () => {
    it('blocks execution when circuit breaker is open for provider', async () => {
      const { shouldBlock } = await import('@/lib/execution/circuit-breaker')
      vi.mocked(shouldBlock).mockResolvedValueOnce({
        blocked: true,
        reason: 'Provider temporarily unavailable',
        state: 'open',
        failureCount5m: 10,
      })

      const result = await evaluateExecutionContract(supabase, {
        organizationId: orgId,
        operationalState: null,
        plane: 'connectors',
        provider: 'jira',
      })

      expect(result.allowed).toBe(false)
      expect(result.decisionCode).toBe('blocked_circuit_open')
    })

    it('allows execution when circuit breaker is closed', async () => {
      const { shouldBlock } = await import('@/lib/execution/circuit-breaker')
      vi.mocked(shouldBlock).mockResolvedValueOnce({
        blocked: false,
        state: 'closed',
        failureCount5m: 0,
      })

      const result = await evaluateExecutionContract(supabase, {
        organizationId: orgId,
        operationalState: null,
        plane: 'connectors',
        provider: 'jira',
      })

      expect(result.allowed).toBe(true)
    })

    it('skips circuit breaker check for non-connector planes', async () => {
      const result = await evaluateExecutionContract(supabase, {
        organizationId: orgId,
        operationalState: null,
        plane: 'sidecar',
        provider: 'jira',
      })

      expect(result.allowed).toBe(true)
      // Circuit breaker check should not be called for sidecar
    })
  })

  describe('SLO Gates', () => {
    it('blocks execution when SLO error budget is exceeded', async () => {
      const { isExecutionWithinSLO } = await import('@/lib/execution/slo')
      vi.mocked(isExecutionWithinSLO).mockResolvedValueOnce(false)

      const result = await evaluateExecutionContract(supabase, {
        organizationId: orgId,
        operationalState: null,
      })

      expect(result.allowed).toBe(false)
      expect(result.decisionCode).toBe('blocked_slo_exceeded')
    })

    it('allows execution when SLO is within budget', async () => {
      const { isExecutionWithinSLO } = await import('@/lib/execution/slo')
      vi.mocked(isExecutionWithinSLO).mockResolvedValueOnce(true)

      const result = await evaluateExecutionContract(supabase, {
        organizationId: orgId,
        operationalState: null,
      })

      expect(result.allowed).toBe(true)
    })
  })

  describe('Priority Order', () => {
    it('prioritizes contract gates over guardian gates', async () => {
      const { getSystemProtocolMode } = await import('@/lib/guardian/mode')
      vi.mocked(getSystemProtocolMode).mockResolvedValueOnce({ mode: 'unsafe' })

      const operational: OperationalState = {
        subject: { type: 'invoice', fingerprint: 'inv-123' },
        state: 'pending',
        assumed: true, // Contract gate should take priority
        reliance: 'verified',
        finality: 'reversible',
        authority_stage: 'settled',
        effective_at: new Date().toISOString(),
        proof: {},
        canonical: false,
        truth_source: 'synthetic',
      }

      const result = await evaluateExecutionContract(supabase, {
        organizationId: orgId,
        operationalState: operational,
      })

      // Contract gate (assumed) should block before guardian gate
      expect(result.allowed).toBe(false)
      expect(result.decisionCode).toBe('skipped_by_contract')
    })

    it('prioritizes guardian gates over kill switch', async () => {
      const { getSystemProtocolMode } = await import('@/lib/guardian/mode')
      const { checkExecutionStatus } = await import('@/lib/execution/kill-switch')
      
      vi.mocked(getSystemProtocolMode).mockResolvedValueOnce({ mode: 'halted' })
      vi.mocked(checkExecutionStatus).mockResolvedValueOnce({
        allowed: false,
        reasonCode: 'GLOBAL_DISABLED',
      })

      const result = await evaluateExecutionContract(supabase, {
        organizationId: orgId,
        operationalState: null,
      })

      // Guardian gate should block before kill switch check
      expect(result.allowed).toBe(false)
      expect(result.decisionCode).toBe('blocked_guardian')
      expect(result.reasonCode).toBe('guardian_halted')
    })
  })
})
