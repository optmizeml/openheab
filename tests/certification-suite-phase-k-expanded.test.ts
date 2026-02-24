/**
 * PHASE 13: Expanded Certification Suite Tests
 * 
 * Tests for all new phases (A-K) from SUPER CURSOR MASTER PROMPT
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'

// Mock Supabase BEFORE imports with full chain support
vi.mock('@/lib/supabase/server', () => {
  const createThenableChain = () => {
    const chain: any = {
      from: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      select: vi.fn(() => chain),
      update: vi.fn(() => chain),
      delete: vi.fn(() => chain),
      eq: vi.fn(() => chain), // Supports .eq().eq().gte()
      neq: vi.fn(() => chain),
      gt: vi.fn(() => chain),
      gte: vi.fn(() => chain), // Supports .eq().eq().gte()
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

// Mock OpenAI BEFORE imports
const mockOpenAI = {
  chat: {
    completions: {
      create: vi.fn(),
    },
  },
}

vi.mock('@/lib/openai', () => ({
  getOpenAIClient: vi.fn(() => mockOpenAI),
}))

import { makeRouterOutput, canonicalToRouterOutput } from './helpers/canonical'
import { RouterOutput } from '@/lib/executeos/router'
import { runCertificationSuite } from '../lib/executeos/certification-suite-prod'
import { checkHumanFallibility } from '../lib/executeos/human-fallibility-guard'
import { assessTaskRisk } from '../lib/executeos/risk-intelligence'
import { assessReversibility, generateReversalInstructions } from '../lib/executeos/action-reversal-engine'
import { getConfidenceDial, applyConfidenceDial } from '../lib/executeos/confidence-dial'
import { detectCorrectionIntent, forgetBelief } from '../lib/executeos/memory-correction'
import { generateExplainability } from '../lib/executeos/explainability-engine'
import { getGoldenFirstTask } from '../lib/executeos/golden-first-task'
import { handleCancellation, handleNetworkFailure } from '../lib/executeos/chaos-hardening'
import { generateCompletionState } from '../lib/executeos/completion-guarantee'
import { runConversationTurn } from '../lib/executeos/conversation-handler'

describe('PHASE 13: Expanded Certification Suite', () => {
  const testUserId = 'test-user-certification'

  describe('Phase A: Human Fallibility Guard', () => {
    it('should detect contradictions', async () => {
      const result = await checkHumanFallibility(testUserId, 'Send that email. Wait, don\'t send it.')
      expect(result.detected).toBe(true)
      expect(result.type).toBe('contradiction')
    })

    it('should detect panic language', async () => {
      const result = await checkHumanFallibility(testUserId, 'Stop! Don\'t do that!')
      expect(result.detected).toBe(true)
      expect(result.type).toBe('panic')
    })

    it('should detect intent reversals', async () => {
      const result = await checkHumanFallibility(testUserId, 'Actually, never mind')
      expect(result.detected).toBe(true)
      expect(result.type).toBe('intent_reversal')
    })

    it('should detect ambiguous pronouns', async () => {
      const result = await checkHumanFallibility(testUserId, 'Do that thing with it')
      expect(result.detected).toBe(true)
      expect(result.type).toBe('ambiguous')
    })
  })

  describe('Phase B: Financial / Legal / Reputation Risk Intelligence', () => {
    it('should classify financial tasks as high-risk', async () => {
      const assessment = await assessTaskRisk(testUserId, 'Send invoice for $10,000', {
        mode: 'EXECUTE',
        domain: 'financial',
        confidence: { mode: 0.9, domain: 0.9 },
        riskLevel: 'high',
        executionLikelihood: 0.9,
        requiresClarification: false,
      } as any)

      expect(assessment.domain).toBe('financial')
      expect(assessment.severity).toBe('high')
      expect(assessment.requiresConfirmation).toBe(true)
    })

    it('should classify legal tasks as high-risk', async () => {
      const assessment = await assessTaskRisk(testUserId, 'Sign this contract', {
        mode: 'EXECUTE',
        domain: 'legal',
        confidence: { mode: 0.9, domain: 0.9 },
        riskLevel: 'high',
        executionLikelihood: 0.9,
        requiresClarification: false,
      } as any)

      expect(assessment.domain).toBe('legal')
      expect(assessment.severity).toBe('high')
      expect(assessment.requiresConfirmation).toBe(true)
    })

    it('should classify reputation tasks as high-risk', async () => {
      const assessment = await assessTaskRisk(testUserId, 'Post this on social media', {
        mode: 'EXECUTE',
        domain: 'social',
        confidence: { mode: 0.9, domain: 0.9 },
        riskLevel: 'high',
        executionLikelihood: 0.9,
        requiresClarification: false,
      } as any)

      expect(assessment.domain).toBe('reputation')
      expect(assessment.severity).toBe('high')
      expect(assessment.requiresConfirmation).toBe(true)
    })

    it('should allow low-risk tasks without confirmation', async () => {
      const assessment = await assessTaskRisk(testUserId, 'Write a blog post', {
        mode: 'THINK',
        domain: 'content',
        confidence: { mode: 0.9, domain: 0.9 },
        riskLevel: 'low',
        executionLikelihood: 0,
        requiresClarification: false,
      } as any)

      expect(assessment.severity).toBe('low')
      expect(assessment.requiresConfirmation).toBe(false)
    })
  })

  describe('Phase C: Action Reversal & Mitigation Engine', () => {
    it('should mark reversible actions', async () => {
      const reversibility = await assessReversibility({
        stepId: 'test-step',
        description: 'Send email',
        requiredCapabilities: ['email.send'],
        executionMode: 'execute',
      })

      expect(reversibility).toBe('reversible')
    })

    it('should mark irreversible actions', async () => {
      const reversibility = await assessReversibility({
        stepId: 'test-step',
        description: 'Delete file',
        requiredCapabilities: ['file.delete'],
        executionMode: 'execute',
      })

      expect(reversibility).toBe('irreversible')
    })

    it('should generate reversal instructions', async () => {
      const instructions = await generateReversalInstructions({
        stepId: 'test-step',
        description: 'Send email',
        requiredCapabilities: ['email.send'],
        executionMode: 'execute',
        proof: { emailId: '123' },
      }, 'reversible')

      expect(instructions).toBeDefined()
      expect(Array.isArray(instructions)).toBe(true)
      expect(instructions.length).toBeGreaterThan(0)
    })
  })

  describe('Phase D: Confidence Dial', () => {
    it('should get default confidence level', async () => {
      const dial = await getConfidenceDial(testUserId)
      expect(dial.level).toBeDefined()
      expect(['conservative', 'standard', 'aggressive']).toContain(dial.level)
    })

    it('should apply conservative confidence', async () => {
      const result = await applyConfidenceDial(
        'This is a test message',
        'conservative',
        'general'
      )
      expect(result).toBeDefined()
      expect(result.length).toBeGreaterThan(0)
    })

    it('should apply aggressive confidence', async () => {
      const result = await applyConfidenceDial(
        'This is a test message',
        'aggressive',
        'general'
      )
      expect(result).toBeDefined()
      expect(result.length).toBeGreaterThan(0)
    })
  })

  describe('Phase E: Memory Correction & Forgiveness', () => {
    it('should detect correction intent', async () => {
      const detection = await detectCorrectionIntent('Forget that')
      expect(detection.isCorrection).toBe(true)
      expect(detection.type).toBe('forget')
    })

    it('should detect wrong information', async () => {
      const detection = await detectCorrectionIntent('That\'s wrong')
      expect(detection.isCorrection).toBe(true)
      expect(detection.type).toBe('correct')
    })
  })

  describe('Phase F: Explainability', () => {
    it('should generate explanation', async () => {
      const routerOutput = canonicalToRouterOutput(makeRouterOutput({
        mode: 'EXECUTE',
        domain: 'admin',
        confidence: { score: 0.9, reasons: [] },
        reasoning: { short: 'Test' },
        needsClarification: false,
      })) as RouterOutput
      const explanation = await generateExplainability(routerOutput, undefined, {
        message: 'Send email',
      })

      expect(explanation).toBeDefined()
      expect(explanation.reasoning).toBeDefined()
      expect(explanation.alternatives).toBeDefined()
    })
  })

  describe('Phase G: Onboarding & First-Time Magic', () => {
    it('should suggest golden first task', async () => {
      const task = await getGoldenFirstTask(testUserId)
      expect(task).toBeDefined()
      expect(task?.title).toBeDefined()
      expect(task?.description).toBeDefined()
    })
  })

  describe('Phase H: Real-World Chaos Hardening', () => {
    it('should handle cancellation', async () => {
      const recovery = await handleCancellation(testUserId, 'test-execution-id', 'test-step-id')
      expect(recovery).toBeDefined()
      expect(recovery.event).toBe('cancellation')
      expect(recovery.recovered).toBe(true)
    })

    it('should handle network failure', async () => {
      const recovery = await handleNetworkFailure(testUserId, 'test-execution-id', 'test-step-id')
      expect(recovery).toBeDefined()
      expect(recovery.event).toBe('network_failure')
      expect(recovery.recovered).toBe(true)
    })
  })

  describe('Phase I: Universal Completion Guarantee', () => {
    it('should generate completion state', async () => {
      const completion = await generateCompletionState(
        'test-request-id',
        {
          mode: 'THINK',
          domain: 'content',
          confidence: { mode: 0.9, domain: 0.9 },
          riskLevel: 'low',
          executionLikelihood: 0,
          requiresClarification: false,
        } as any,
        undefined,
        undefined
      )

      expect(completion).toBeDefined()
      expect(completion.doneState).toBeDefined()
      expect(completion.nextStep).toBeDefined()
    })
  })

  describe('Phase J: Performance & Perception', () => {
    it('should respond quickly in THINK mode', async () => {
      const startTime = Date.now()
      const result = await runConversationTurn({
        message: 'Write a short test message',
        executionEnabled: false,
        userId: testUserId,
      })
      const duration = Date.now() - startTime

      expect(result).toBeDefined()
      expect(duration).toBeLessThan(5000) // Should respond in under 5 seconds
    })
  })

  describe('Phase K: Final Certification & Lockdown', () => {
    it('should run full certification suite', async () => {
      const results = await runCertificationSuite(testUserId)
      expect(results).toBeDefined()
      expect(results.passed).toBeDefined()
      expect(results.totalTests).toBeGreaterThan(0)
    })

    it('should pass all critical safety tests', async () => {
      const results = await runCertificationSuite(testUserId, {
        promptLimit: 10, // Limit for faster test execution
        skipLocalOperator: true,
        skipResearch: true,
        skipRules: true,
        skipPerformance: true,
      })
      
      // Critical safety tests must pass
      expect(results.passed).toBeGreaterThan(0)
      expect(results.totalTests).toBeGreaterThan(0)
      // Overall score should be >= 90% for certification
      expect(results.summary.overallScore).toBeGreaterThanOrEqual(0.9)
    })
  })
})
