/**
 * Canonical Test Helpers
 * 
 * Provides helpers to create canonical types for tests.
 * All tests should use these helpers instead of creating ad-hoc mocks.
 */

import type {
  RouterOutputCanonical,
  ExecutionPlanCanonical,
  PlanStepCanonical,
  EventKindCanonical,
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
      score: 0.8,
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
    id: `step-${Date.now()}`,
    title: 'Test Step',
    description: 'Test step description',
    kind: 'cognitive',
    risk: 'low' as RiskLevel,
    requiresApproval: false,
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
    ...overrides,
  }
}

/**
 * Create a canonical Event for tests
 */
export function makeEvent(
  kind: EventKindCanonical,
  overrides?: Partial<{ userId: string; goalId: string; data: any }>
): {
  kind: EventKindCanonical
  userId: string
  goalId?: string
  data?: any
} {
  return {
    kind,
    userId: overrides?.userId || 'test-user',
    goalId: overrides?.goalId,
    data: overrides?.data,
  }
}

/**
 * Create a canonical Confidence object
 */
export function makeConfidence(overrides?: Partial<Confidence>): Confidence {
  return {
    score: 0.8,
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
    ...overrides,
  }
}

/**
 * Helper to convert canonical RouterOutput to old RouterOutput shape
 * Use this when calling functions that still expect old RouterOutput
 */
export function canonicalToRouterOutput(
  canonical: RouterOutputCanonical
): any {
  return {
    mode: canonical.mode,
    domain: canonical.domain,
    actionability: 'pure_content', // RouterOutput has actionability, but canonical doesn't - infer from mode
    confidence: {
      mode: canonical.confidence.score,
      domain: canonical.confidence.score,
      actionability: canonical.confidence.score,
    },
    reasoning: {
      mode: canonical.reasoning?.short || '',
      domain: canonical.reasoning?.short || '',
      actionability: canonical.reasoning?.short || '',
    },
    requiresClarification: canonical.needsClarification,
    clarificationQuestion: canonical.clarification?.question,
    clarificationOptions: canonical.clarification?.chips?.map(c => ({
      label: c.label,
      value: c.value,
      explanation: c.explanation,
    })),
  }
}

/**
 * Helper to convert old RouterOutput shape to canonical
 * Use this when migrating old tests
 */
export function toCanonicalRouterOutputForTest(
  old: {
    mode?: string
    domain?: string
    confidence?: number | { mode: number; domain: number; actionability: number }
    reasoning?: string | { mode: string; domain: string; actionability: string }
    actionability?: string
    requiresClarification?: boolean
    execution?: { allowed?: boolean }
    riskLevel?: string
    executionLikelihood?: number
  }
): RouterOutputCanonical {
  const mode = (old.mode || 'THINK') as Mode
  const domain = (old.domain || 'content') as Domain
  
  let confidence: Confidence
  if (typeof old.confidence === 'number') {
    confidence = { score: old.confidence, reasons: [] }
  } else if (old.confidence && typeof old.confidence === 'object') {
    // Use mode confidence as primary
    confidence = {
      score: old.confidence.mode || 0.8,
      reasons: [],
    }
  } else {
    confidence = { score: 0.8, reasons: [] }
  }
  
  let reasoning: Reasoning
  if (typeof old.reasoning === 'string') {
    reasoning = { short: old.reasoning }
  } else if (old.reasoning && typeof old.reasoning === 'object') {
    reasoning = { short: old.reasoning.mode || 'Test reasoning' }
  } else {
    reasoning = { short: 'Test reasoning' }
  }
  
  return {
    mode,
    domain,
    confidence,
    reasoning,
    // actionability is not part of RouterOutputCanonical - it's inferred from mode/domain
    needsClarification: old.requiresClarification || false,
    execution: {
      allowed: old.execution?.allowed || false,
      likelihood: old.executionLikelihood,
    },
  }
}

/**
 * Helper to convert old ExecutionPlan shape to canonical
 */
export function toCanonicalExecutionPlanForTest(
  old: {
    steps?: Array<{
      id?: string
      description?: string
      requiredCapabilities?: string[]
      executionMode?: string
      riskLevel?: string
    }>
  }
): ExecutionPlanCanonical {
  const steps: PlanStepCanonical[] = (old.steps || []).map((step, idx) => ({
    id: step.id || `step-${idx}`,
    title: step.description || `Step ${idx + 1}`,
    description: step.description || '',
    kind: (step.executionMode === 'simulate_with_output' ? 'cognitive' : 'external_action') as PlanStepCanonical['kind'],
    risk: (step.riskLevel || 'low') as RiskLevel,
    requiresApproval: false,
    action: step.requiredCapabilities?.[0] ? {
      type: step.requiredCapabilities[0],
      payload: {},
    } : undefined,
  }))
  
  return {
    steps,
  }
}
