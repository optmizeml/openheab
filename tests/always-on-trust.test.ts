/**
 * PHASE 7: Always-On Trust Tests
 * 
 * Tests for always-on trust enforcement, hallucination detection,
 * proof enforcement, and rollback mechanisms.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  checkRouterTrust,
  checkPlannerTrust,
  checkExecutorTrust,
  checkContentTrust,
  generateTrustSignals,
  performTrustRollback,
  type TrustCheckResult,
  type TrustViolation,
} from '../lib/executeos/always-on-trust'
import type { RouterOutputCanonical, ExecutionPlanCanonical } from '@/lib/executeos/types/canonical'
import { makeRouterOutput, makeExecutionPlan, canonicalToRouterOutput } from './helpers/canonical'
import { RouterOutput } from '../lib/executeos/router'

// Mock dependencies - use hoisted to ensure mock is available
const mockOpenAI = vi.hoisted(() => ({
  chat: {
    completions: {
      create: vi.fn().mockResolvedValue({
        choices: [
          {
            message: {
              content: JSON.stringify({
                hasHallucination: false,
              }),
            },
          },
        ],
      }),
    },
  },
}))

vi.mock('../lib/openai', () => ({
  getOpenAIClient: vi.fn(() => mockOpenAI),
}))

vi.mock('../lib/supabase/server', () => {
  const createThenableChain = () => {
    const chain: any = {
      from: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      select: vi.fn(() => chain),
      update: vi.fn(() => chain),
      delete: vi.fn(() => chain),
      eq: vi.fn(() => chain),
      neq: vi.fn(() => chain),
      gt: vi.fn(() => chain),
      gte: vi.fn(() => chain),
      lt: vi.fn(() => chain),
      lte: vi.fn(() => chain),
      like: vi.fn(() => chain),
      ilike: vi.fn(() => chain),
      is: vi.fn(() => chain),
      in: vi.fn(() => chain),
      contains: vi.fn(() => chain),
      or: vi.fn(() => chain),
      and: vi.fn(() => chain),
      order: vi.fn(() => chain),
      limit: vi.fn(() => chain),
      range: vi.fn(() => chain),
      single: vi.fn(() => Promise.resolve({ data: null, error: null })),
      maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
      then: vi.fn((resolve) => Promise.resolve({ data: [], error: null }).then(resolve)),
      catch: vi.fn((reject) => Promise.resolve({ data: [], error: null }).catch(reject)),
    }
    return chain
  }
  
  const queryChain = createThenableChain()
  
  return {
    createClient: vi.fn(async () => ({
      from: vi.fn(() => queryChain),
    })),
  }
})

vi.mock('../lib/executeos/user-constitution', () => ({
  checkPlanAgainstRules: vi.fn().mockResolvedValue({
    passed: true,
    violations: [],
    shouldRollback: false,
  }),
  checkContentAgainstRules: vi.fn().mockResolvedValue({
    passed: true,
    violations: [],
    shouldRollback: false,
  }),
}))

vi.mock('../lib/executeos/proof-enforcement', () => ({
  enforceProofBundle: vi.fn().mockResolvedValue({
    hasProof: true,
    proofBundleId: 'test-proof-id',
    incomplete: false,
    verificationRequired: false,
  }),
}))

describe('PHASE 7: Always-On Trust', () => {
  const mockRouterOutput = makeRouterOutput({
    mode: 'THINK',
    domain: 'content',
    confidence: {
      score: 0.9,
      reasons: ['Content generation'],
    },
    reasoning: {
      short: 'Content generation',
    },
    needsClarification: false,
  })

  const mockPlan = makeExecutionPlan({
    steps: [
      {
        id: 'step-1',
        title: 'Test step',
        description: 'Test step',
        kind: 'external_action',
        risk: 'low',
        requiresApproval: false,
        action: {
          type: 'test_capability',
          payload: {},
        },
      },
    ],
  })

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Router Trust Check', () => {
    it('should check router trust', async () => {
      const routerOutputForCheck = canonicalToRouterOutput(mockRouterOutput) as RouterOutput
      const result = await checkRouterTrust('test-user', 'test message', routerOutputForCheck)

      expect(result).toHaveProperty('trusted')
      expect(result).toHaveProperty('violations')
      expect(result).toHaveProperty('requiresRollback')
      expect(Array.isArray(result.violations)).toBe(true)
    })

    it('should detect low confidence EXECUTE routing', async () => {
      const lowConfidenceOutput = makeRouterOutput({
        ...mockRouterOutput,
        mode: 'EXECUTE',
        confidence: { score: 0.7, reasons: ['Low confidence'] },
      })
      const routerOutputForCheck = canonicalToRouterOutput(lowConfidenceOutput) as RouterOutput
      const result = await checkRouterTrust('test-user', 'test message', routerOutputForCheck)

      // Should detect potential hallucination
      expect(result.violations.length).toBeGreaterThan(0)
      expect(result.violations.some(v => v.type === 'hallucination')).toBe(true)
    })

    it('should detect contradictory routing', async () => {
      // Create RouterOutput directly to ensure actionability is set correctly
      // The contradiction is: THINK mode with requires_external_action
      const routerOutputForCheck: RouterOutput = {
        mode: 'THINK',
        domain: 'content',
        actionability: 'requires_external_action', // This creates the contradiction
        confidence: {
          mode: 0.9,
          domain: 0.9,
          actionability: 0.9,
        },
        reasoning: {
          mode: 'Content generation',
          domain: 'Content domain',
          actionability: 'Requires external action',
        },
        requiresClarification: false,
      }
      
      // Message that clearly requests execution
      const result = await checkRouterTrust('test-user', 'Send an email to john@example.com right now', routerOutputForCheck)

      // Should detect contradiction between THINK mode and external action requirement
      expect(result.violations.length).toBeGreaterThan(0)
      expect(result.violations.some(v => v.type === 'hallucination')).toBe(true)
    })
  })

  describe('Planner Trust Check', () => {
    it('should check planner trust', async () => {
      const routerOutputForCheck = canonicalToRouterOutput(mockRouterOutput) as RouterOutput
      const result = await checkPlannerTrust('test-user', mockPlan, routerOutputForCheck)

      expect(result).toHaveProperty('trusted')
      expect(result).toHaveProperty('violations')
      expect(result).toHaveProperty('requiresRollback')
    })

    it('should detect missing proof generation in plan', async () => {
      const planWithoutProof = makeExecutionPlan({
        ...mockPlan,
        steps: [
          {
            id: 'step-1',
            title: 'Execute action',
            description: 'Execute action',
            kind: 'external_action',
            risk: 'high',
            requiresApproval: true,
            action: {
              type: 'test_capability',
              payload: {},
            },
          },
        ],
      })

      const routerOutputForCheck = canonicalToRouterOutput(mockRouterOutput) as RouterOutput
      const result = await checkPlannerTrust('test-user', planWithoutProof, routerOutputForCheck)

      // Should detect missing proof
      expect(result.violations.some(v => v.type === 'proof')).toBe(true)
    })
  })

  describe('Executor Trust Check', () => {
    it('should check executor trust', async () => {
      const result = await checkExecutorTrust('test-user', 'test-action-id', 'test_action')

      expect(result).toHaveProperty('trusted')
      expect(result).toHaveProperty('violations')
      expect(result).toHaveProperty('requiresRollback')
    })

    it('should detect missing proof bundle', async () => {
      const { enforceProofBundle } = await import('../lib/executeos/proof-enforcement')
      vi.mocked(enforceProofBundle).mockResolvedValueOnce({
        hasProof: false,
        incomplete: true,
        verificationRequired: true,
        error: 'Proof bundle missing',
      })

      const result = await checkExecutorTrust('test-user', 'test-action-id', 'send_email')

      expect(result.violations.some(v => v.type === 'proof')).toBe(true)
      expect(result.requiresRollback).toBe(true)
    })

    it('should detect execution hallucination', async () => {
      const proofWithoutExternalId = {
        actionId: 'test-action-id',
        timestamp: new Date().toISOString(),
        action: 'send_email',
        payload: { to: 'test@example.com' },
        result: { success: true },
        // Missing externalId or externalLink
      }

      const result = await checkExecutorTrust('test-user', 'test-action-id', 'send_email', proofWithoutExternalId)

      expect(result.violations.some(v => v.type === 'hallucination')).toBe(true)
    })
  })

  describe('Content Trust Check', () => {
    it('should check content trust', async () => {
      const routerOutputForCheck = canonicalToRouterOutput(mockRouterOutput) as RouterOutput
      const result = await checkContentTrust('test-user', 'Test content', routerOutputForCheck)

      expect(result).toHaveProperty('trusted')
      expect(result).toHaveProperty('violations')
      expect(result).toHaveProperty('requiresRollback')
    })

    it('should detect execution claims without proof', async () => {
      const contentWithClaim = 'I sent the email to the customer.'

      // Mock LLM to return error so it falls back to pattern detection
      // Pattern detection should catch "I sent" -> "i sent" matches "i sent" pattern
      mockOpenAI.chat.completions.create.mockRejectedValueOnce(new Error('LLM unavailable'))

      const routerOutputForCheck = canonicalToRouterOutput(mockRouterOutput) as RouterOutput
      const result = await checkContentTrust('test-user', contentWithClaim, routerOutputForCheck)

      // Should detect hallucination (execution claim without proof)
      // Pattern detection should catch "i sent" in lowercase content
      expect(result.violations.some(v => v.type === 'hallucination')).toBe(true)
    })

    it('should detect unsupported factual claims', async () => {
      const contentWithFacts = 'Studies show that 90% of customers prefer this approach.'

      // Mock hallucination detection to return true for unsupported factual claims
      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [
          {
            message: {
              content: JSON.stringify({
                hasHallucination: true,
                reason: 'Unsupported factual claim without citation',
                severity: 'medium',
              }),
            },
          },
        ],
      })

      const routerOutputForCheck = canonicalToRouterOutput(mockRouterOutput) as RouterOutput
      const result = await checkContentTrust('test-user', contentWithFacts, routerOutputForCheck)

      // Should detect hallucination (factual claim without citation)
      expect(result.violations.some(v => v.type === 'hallucination')).toBe(true)
    })
  })

  describe('Trust Signals', () => {
    it('should generate trust signals', async () => {
      const signals = await generateTrustSignals('test-user', {
        type: 'executor',
        actionId: 'test-action-id',
      })

      expect(signals).toHaveProperty('proofAvailable')
      expect(signals).toHaveProperty('canUndo')
      expect(signals).toHaveProperty('confidence')
      expect(signals).toHaveProperty('uncertaintyDisclosed')
    })

    it('should include why explanation for executor', async () => {
      const signals = await generateTrustSignals('test-user', {
        type: 'executor',
        actionId: 'test-action-id',
      })

      expect(signals.whyIDidThis).toBeDefined()
    })
  })

  describe('Rollback Mechanism', () => {
    it('should perform rollback for trust violation', async () => {
      const violation: TrustViolation = {
        type: 'constitution',
        severity: 'critical',
        message: 'Constitution rule violated',
        detectedAt: new Date().toISOString(),
      }

      const result = await performTrustRollback('test-user', violation, {})

      expect(result.success).toBe(true)
      expect(result.message).toBeDefined()
    })

    it('should handle different violation types', async () => {
      const violationTypes: TrustViolation['type'][] = [
        'constitution',
        'proof',
        'hallucination',
        'execution',
      ]

      for (const type of violationTypes) {
        const violation: TrustViolation = {
          type,
          severity: 'critical',
          message: `${type} violation`,
          detectedAt: new Date().toISOString(),
        }

        const result = await performTrustRollback('test-user', violation, {})
        expect(result.success).toBe(true)
      }
    })
  })

  describe('Integration', () => {
    it('should perform complete trust check workflow', async () => {
      // 1. Router trust check
      const routerOutputForCheck = canonicalToRouterOutput(mockRouterOutput) as RouterOutput
      const routerCheck = await checkRouterTrust('test-user', 'test message', routerOutputForCheck)
      expect(routerCheck).toBeDefined()

      // 2. Planner trust check
      const routerOutputForPlannerCheck = canonicalToRouterOutput(mockRouterOutput) as RouterOutput
      const plannerCheck = await checkPlannerTrust('test-user', mockPlan, routerOutputForPlannerCheck)
      expect(plannerCheck).toBeDefined()

      // 3. Executor trust check
      const executorCheck = await checkExecutorTrust('test-user', 'test-action-id', 'test_action')
      expect(executorCheck).toBeDefined()

      // 4. Content trust check
      const routerOutputForContentCheck = canonicalToRouterOutput(mockRouterOutput) as RouterOutput
      const contentCheck = await checkContentTrust('test-user', 'Test content', routerOutputForContentCheck)
      expect(contentCheck).toBeDefined()

      // 5. Generate trust signals
      const signals = await generateTrustSignals('test-user', {
        type: 'executor',
        actionId: 'test-action-id',
      })
      expect(signals).toBeDefined()
    })
  })
})
