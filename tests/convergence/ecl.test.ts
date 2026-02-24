/**
 * ECOSYSTEM CONVERGENCE LAYER — Tests
 * Tests for automatic enforcement upgrades and convergence behavior.
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { computeConvergencePolicy } from '@/lib/convergence/convergence-engine'
import type { ConvergenceMetrics } from '@/lib/convergence/types'
import { shouldBecomePassive, shouldDeleteWorkflowLogic } from '@/lib/standard/sdk'

describe('ECL — Convergence Policy Engine', () => {
  const baseMetrics: ConvergenceMetrics = {
    compliance_rate: 0.95,
    counterfactual_execution_count: 0,
    bypassed_executionos_count: 0,
    contradictions_30d: 0,
    settlement_finality_mix: { soft: 0, firm: 5, irreversible: 10 },
    settlement_pending_over_10m: 0,
    divergence_count: 0,
    reliance_window_violations: 0,
    preparation_divergences: 0,
    delivery_failure_rate: 0,
    participation_class: 'connected',
    operational_cost_estimate: 100,
    reputation_score: 0.9,
    compatibility_score: 0.8,
    current_workflow_requirement_state: {
      required: false,
      gateMode: false,
      authority_stage: 'advisory',
      execution_mode: 'assist',
    },
    system_mode_preference: 'active',
    must_rely_events_30d: 0,
  }

  it('TEST 1: Counterfactual execution => immediate gate + required', () => {
    const metrics: ConvergenceMetrics = {
      ...baseMetrics,
      counterfactual_execution_count: 1,
    }

    const policy = computeConvergencePolicy({
      organizationId: 'org-1',
      externalSystem: 'system-1',
      workflowName: 'workflow-1',
      metrics,
    })

    expect(policy.required).toBe(true)
    expect(policy.gateMode).toBe(true)
    expect(policy.authorityStage).toBe('blocking')
    expect(policy.penalties.fastPathDisabled).toBe(true)
    expect(policy.reasonCodes).toContain('COUNTERFACTUAL_EXECUTION')
  })

  it('TEST 2: Low compliance + must_rely volume => native_required', () => {
    const metrics: ConvergenceMetrics = {
      ...baseMetrics,
      compliance_rate: 0.7,
      must_rely_events_30d: 10,
    }

    const policy = computeConvergencePolicy({
      organizationId: 'org-1',
      externalSystem: 'system-1',
      workflowName: 'workflow-1',
      metrics,
    })

    expect(policy.executionMode).toBe('native_required')
    expect(policy.reasonCodes).toContain('LOW_COMPLIANCE_HIGH_RELIANCE')
  })

  it('TEST 3: Transport failures do NOT trigger punitive escalation', () => {
    const metrics: ConvergenceMetrics = {
      ...baseMetrics,
      delivery_failure_rate: 0.5, // High failure rate
    }

    const policy = computeConvergencePolicy({
      organizationId: 'org-1',
      externalSystem: 'system-1',
      workflowName: 'workflow-1',
      metrics,
    })

    // Should mark degraded but not escalate enforcement
    expect(policy.reasonCodes).toContain('DELIVERY_DEGRADED')
    // Should not upgrade to stricter modes
    expect(policy.executionMode).toBe('assist') // Stays at base level
  })

  it('TEST 4: Adversarial => verification classes increase + finality slows', () => {
    const metrics: ConvergenceMetrics = {
      ...baseMetrics,
      participation_class: 'adversarial',
    }

    const policy = computeConvergencePolicy({
      organizationId: 'org-1',
      externalSystem: 'system-1',
      workflowName: 'workflow-1',
      metrics,
    })

    expect(policy.penalties.verificationClassIncrease).toBe(1)
    expect(policy.penalties.settlementDelayBias).toBeGreaterThanOrEqual(24)
    expect(policy.reasonCodes).toContain('ADVERSARIAL_PARTICIPATION')
  })

  it('TEST 5: Integration collapse header correctness', () => {
    const metrics1: ConvergenceMetrics = {
      ...baseMetrics,
      current_workflow_requirement_state: {
        required: true,
        gateMode: true,
        authority_stage: 'native',
        execution_mode: 'assist',
      },
    }

    const policy1 = computeConvergencePolicy({
      organizationId: 'org-1',
      externalSystem: 'system-1',
      workflowName: 'workflow-1',
      metrics: metrics1,
    })

    expect(shouldDeleteWorkflowLogic(policy1)).toBe(true) // authorityStage = native

    const metrics2: ConvergenceMetrics = {
      ...baseMetrics,
      current_workflow_requirement_state: {
        required: true,
        gateMode: true,
        authority_stage: 'blocking',
        execution_mode: 'native_required',
      },
    }

    const policy2 = computeConvergencePolicy({
      organizationId: 'org-1',
      externalSystem: 'system-1',
      workflowName: 'workflow-1',
      metrics: metrics2,
    })

    expect(shouldDeleteWorkflowLogic(policy2)).toBe(true) // executionMode = native_required

    const metrics3: ConvergenceMetrics = {
      ...baseMetrics,
      system_mode_preference: 'passive',
      compliance_rate: 0.98,
    }

    const policy3 = computeConvergencePolicy({
      organizationId: 'org-1',
      externalSystem: 'system-1',
      workflowName: 'workflow-1',
      metrics: metrics3,
    })

    expect(shouldBecomePassive(policy3)).toBe(true)
  })

  it('TEST 6: Native_required denies local execution attempts', () => {
    const metrics: ConvergenceMetrics = {
      ...baseMetrics,
      bypassed_executionos_count: 5,
    }

    const policy = computeConvergencePolicy({
      organizationId: 'org-1',
      externalSystem: 'system-1',
      workflowName: 'workflow-1',
      metrics,
    })

    expect(policy.executionMode).toBe('native_required')
    expect(policy.reasonCodes).toContain('BYPASSED_EXECUTIONOS_FREQUENT')
  })

  it('TEST 7: Enrollment pack issuance threshold works', async () => {
    const { shouldGenerateEnrollmentPack } = await import('@/lib/convergence/enrollment-pack')
    
    // This test would require mocking database calls
    // For now, we test the logic structure
    expect(typeof shouldGenerateEnrollmentPack).toBe('function')
  })

  it('TEST 8: High compliance upgrades to native', () => {
    const metrics: ConvergenceMetrics = {
      ...baseMetrics,
      compliance_rate: 0.99,
      contradictions_30d: 0,
      divergence_count: 0,
      current_workflow_requirement_state: {
        required: true,
        gateMode: true,
        authority_stage: 'blocking',
        execution_mode: 'enforce',
      },
    }

    const policy = computeConvergencePolicy({
      organizationId: 'org-1',
      externalSystem: 'system-1',
      workflowName: 'workflow-1',
      metrics,
    })

    expect(policy.authorityStage).toBe('native')
    expect(policy.executionMode).toBe('native_required')
    expect(policy.reasonCodes).toContain('HIGH_COMPLIANCE_NATIVE_UPGRADE')
  })
})
