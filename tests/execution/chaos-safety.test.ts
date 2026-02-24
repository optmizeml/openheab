/**
 * CHAOS SAFETY TEST — Randomized plan execution under adverse conditions
 */

import { describe, it, expect } from 'vitest'
import { computeExecutionPlan } from '@/lib/execution/plan/plan-engine'
import { buildOperationalState } from '@/lib/standard/state-primitive'

describe('Chaos safety: randomized execution under adverse conditions', () => {
  it('should block execution when guardian degraded', () => {
    const operational = buildOperationalState({
      subject: { type: 'jira_issue', fingerprint: 'TEST-123' },
      state: 'pending',
      proof: null,
    })

    const plan = computeExecutionPlan({
      operational,
      guardianMode: 'degraded',
      organizationId: 'test-org',
      scopeAllowedPlanes: ['connectors'],
      intentExistsForSubject: true,
      behaviorMode: 'verify',
      diffResult: {
        status: 'drift',
        repairAllowed: true,
        recommendedRepairPlane: 'cloud',
        reason: 'test',
      },
    })

    // Degraded mode: only non-destructive actions allowed
    expect(plan.plane).toBe('none')
    expect(plan.reason).toBe('guardian_degraded')
  })

  it('should block execution when guardian halted', () => {
    const operational = buildOperationalState({
      subject: { type: 'jira_issue', fingerprint: 'TEST-123' },
      state: 'pending',
      proof: null,
    })

    const plan = computeExecutionPlan({
      operational,
      guardianMode: 'halted',
      organizationId: 'test-org',
      scopeAllowedPlanes: ['connectors'],
      intentExistsForSubject: true,
      behaviorMode: 'verify',
      diffResult: {
        status: 'drift',
        repairAllowed: true,
        recommendedRepairPlane: 'cloud',
        reason: 'test',
      },
    })

    expect(plan.plane).toBe('none')
    expect(plan.reason).toBe('guardian_halted')
  })

  it('should block execution when assumed', () => {
    const operational = buildOperationalState({
      subject: { type: 'jira_issue', fingerprint: 'TEST-123' },
      state: 'pending',
      proof: null,
    })
    operational.assumed = true

    const plan = computeExecutionPlan({
      operational,
      guardianMode: 'normal',
      organizationId: 'test-org',
      scopeAllowedPlanes: ['connectors'],
      intentExistsForSubject: true,
      behaviorMode: 'verify',
      diffResult: {
        status: 'drift',
        repairAllowed: true,
        recommendedRepairPlane: 'cloud',
        reason: 'test',
      },
    })

    expect(plan.plane).toBe('none')
    expect(plan.reason).toBe('assumed_or_must_rely_or_irreversible')
  })

  it('should block execution when must_rely', () => {
    const operational = buildOperationalState({
      subject: { type: 'jira_issue', fingerprint: 'TEST-123' },
      state: 'pending',
      proof: null,
    })
    operational.reliance = 'must_rely'

    const plan = computeExecutionPlan({
      operational,
      guardianMode: 'normal',
      organizationId: 'test-org',
      scopeAllowedPlanes: ['connectors'],
      intentExistsForSubject: true,
      behaviorMode: 'verify',
      diffResult: {
        status: 'drift',
        repairAllowed: true,
        recommendedRepairPlane: 'cloud',
        reason: 'test',
      },
    })

    expect(plan.plane).toBe('none')
    expect(plan.reason).toBe('assumed_or_must_rely_or_irreversible')
  })

  it('should block execution when irreversible', () => {
    const operational = buildOperationalState({
      subject: { type: 'jira_issue', fingerprint: 'TEST-123' },
      state: 'pending',
      proof: null,
    })
    operational.finality = 'irreversible'

    const plan = computeExecutionPlan({
      operational,
      guardianMode: 'normal',
      organizationId: 'test-org',
      scopeAllowedPlanes: ['connectors'],
      intentExistsForSubject: true,
      behaviorMode: 'verify',
      diffResult: {
        status: 'drift',
        repairAllowed: true,
        recommendedRepairPlane: 'cloud',
        reason: 'test',
      },
    })

    expect(plan.plane).toBe('none')
    expect(plan.reason).toBe('assumed_or_must_rely_or_irreversible')
  })

  it('should block execution when scopes missing', () => {
    const operational = buildOperationalState({
      subject: { type: 'jira_issue', fingerprint: 'TEST-123' },
      state: 'pending',
      proof: null,
    })

    const plan = computeExecutionPlan({
      operational,
      guardianMode: 'normal',
      organizationId: 'test-org',
      scopeAllowedPlanes: [], // No allowed planes
      intentExistsForSubject: true,
      behaviorMode: 'verify',
      diffResult: {
        status: 'drift',
        repairAllowed: true,
        recommendedRepairPlane: 'cloud',
        reason: 'test',
      },
    })

    expect(plan.plane).toBe('none')
    expect(plan.reason).toBe('missing_scope_binding')
  })
})
