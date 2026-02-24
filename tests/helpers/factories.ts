/**
 * Test Factories - Canonical Type Factories
 * 
 * Provides factories for creating canonical types in tests.
 * All tests MUST use these factories instead of hand-rolling objects.
 * 
 * Usage:
 *   import { makeRouterOutput, makeExecutionPlan, makePlanStep } from '@/tests/helpers/factories'
 *   
 *   const routerOutput = makeRouterOutput({ mode: 'THINK' })
 *   const plan = makeExecutionPlan({ steps: [makePlanStep()] })
 */

import type {
  RouterOutputCanonical,
  ExecutionPlanCanonical,
  PlanStepCanonical,
  Mode,
  Domain,
  Confidence,
  Reasoning,
  RiskLevel,
} from '@/lib/executeos/types/canonical'

/**
 * Create a canonical RouterOutput for tests
 */
export function makeRouterOutput(
  overrides?: Partial<RouterOutputCanonical>
): RouterOutputCanonical {
  return {
    mode: 'THINK' as Mode,
    domain: 'content' as Domain,
    confidence: {
      score: 0.9,
      reasons: ['Test confidence'],
    },
    reasoning: {
      short: 'Test reasoning',
    },
    needsClarification: false,
    execution: {
      allowed: false,
    },
    ...overrides,
  }
}

/**
 * Create a canonical PlanStep for tests
 */
export function makePlanStep(
  overrides?: Partial<PlanStepCanonical>
): PlanStepCanonical {
  return {
    id: `step-${Date.now()}-${Math.random().toString(36).substring(7)}`,
    title: 'Test Step',
    description: 'Test step description',
    kind: 'external_action',
    risk: 'low' as RiskLevel,
    requiresApproval: false,
    action: {
      type: 'test_action',
      payload: {},
    },
    ...overrides,
  }
}

/**
 * Create a canonical ExecutionPlan for tests
 */
export function makeExecutionPlan(
  overrides?: Partial<ExecutionPlanCanonical>
): ExecutionPlanCanonical {
  return {
    steps: [makePlanStep()],
    estimatedTotalDuration: 1000,
    canExecuteFully: true,
    ...overrides,
  }
}

/**
 * Create a canonical Confidence object
 */
export function makeConfidence(overrides?: Partial<Confidence>): Confidence {
  return {
    score: 0.9,
    reasons: ['Test reason'],
    ...overrides,
  }
}

/**
 * Create a canonical Reasoning object
 */
export function makeReasoning(overrides?: Partial<Reasoning>): Reasoning {
  return {
    short: 'Test reasoning',
    bullets: ['Test bullet'],
    ...overrides,
  }
}

/**
 * Factory for creating test run/goal/thread records
 */
export function makeRunRecord(overrides?: Record<string, any>) {
  return {
    id: `run-${Date.now()}`,
    user_id: 'test-user-id',
    goal_id: `goal-${Date.now()}`,
    status: 'active',
    created_at: new Date().toISOString(),
    ...overrides,
  }
}

export function makeGoalRecord(overrides?: Record<string, any>) {
  return {
    id: `goal-${Date.now()}`,
    user_id: 'test-user-id',
    type: 'task',
    input: {},
    status: 'active',
    created_at: new Date().toISOString(),
    ...overrides,
  }
}

export function makeThreadRecord(overrides?: Record<string, any>) {
  return {
    id: `thread-${Date.now()}`,
    user_id: 'test-user-id',
    title: 'Test Thread',
    created_at: new Date().toISOString(),
    ...overrides,
  }
}

/**
 * Factory for creating proof bundles
 */
export function makeProofBundle(overrides?: Record<string, any>) {
  return {
    id: `proof-${Date.now()}`,
    connector: 'test',
    action: 'test_action',
    timestamp: new Date().toISOString(),
    proof: {
      id: 'test-proof-id',
      link: 'https://example.com/proof',
    },
    ...overrides,
  }
}
