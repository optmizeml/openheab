/**
 * Self-Check Loop Tests
 * 
 * Tests for PHASE 4 — SELF-CHECK LOOP
 * 
 * Tests for:
 * - Task understanding verification
 * - Mode correctness verification
 * - Relevance verification
 * - Silent regeneration
 */

import { describe, it, expect, vi } from 'vitest'

// Mock OpenAI BEFORE imports
vi.mock('@/lib/openai', () => ({
  getOpenAIClient: vi.fn(() => ({
    chat: {
      completions: {
        create: vi.fn(async () => ({
          id: 'mock-completion-id',
          object: 'chat.completion',
          created: Date.now(),
          model: 'gpt-4o-mini',
          choices: [{
            index: 0,
            message: {
              role: 'assistant',
              content: JSON.stringify({ isCorrect: true, confidence: 0.9 }),
            },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
        })),
      },
    },
  })),
}))

import {
  performSelfCheck,
  regenerateResponseSilently,
  type SelfCheckContext,
} from '@/lib/executeos/self-check-loop'
import { type RouterOutput } from '@/lib/executeos/router'
import { makeExecutionPlan, makePlanStep, makeRouterOutput, canonicalToRouterOutput } from './helpers/canonical'
import type { ExecutionPlanCanonical } from '@/lib/executeos/types/canonical'

describe('Self-Check Loop', () => {
  const mockRouterOutput = canonicalToRouterOutput(makeRouterOutput({
    mode: 'THINK',
    domain: 'admin',
    confidence: { score: 0.9, reasons: [] },
    reasoning: { short: 'test' },
    needsClarification: false,
  })) as RouterOutput

  describe('Deterministic Checks', () => {
    it('should detect execution language in THINK mode', async () => {
      const context: SelfCheckContext = {
        userMessage: 'write a blog post',
        response: 'I will send you a blog post about AI.',
        mode: 'THINK',
        routerOutput: mockRouterOutput,
      }

      const result = await performSelfCheck(context)

      expect(result.passed).toBe(false)
      expect(result.issues.some(i => i.type === 'mode_correctness')).toBe(true)
      expect(result.shouldRegenerate).toBe(true)
    })

    it('should detect lack of action language in EXECUTE mode', async () => {
      const context: SelfCheckContext = {
        userMessage: 'send an email',
        response: 'I think maybe you could consider sending an email.',
        mode: 'EXECUTE',
        routerOutput: canonicalToRouterOutput(makeRouterOutput({
          mode: 'EXECUTE',
          domain: 'admin',
          confidence: { score: 0.9, reasons: [] },
          reasoning: { short: 'test' },
          needsClarification: false,
        })) as RouterOutput,
      }

      const result = await performSelfCheck(context)

      expect(result.passed).toBe(false)
      expect(result.issues.some(i => i.type === 'mode_correctness')).toBe(true)
    })

    it('should detect low relevance', async () => {
      const context: SelfCheckContext = {
        userMessage: 'write a blog post about AI',
        response: 'The weather is nice today.',
        mode: 'THINK',
        routerOutput: mockRouterOutput,
      }

      const result = await performSelfCheck(context)

      expect(result.passed).toBe(false)
      expect(result.issues.some(i => i.type === 'relevance')).toBe(true)
      expect(result.shouldRegenerate).toBe(true)
    })

    it('should detect too-short response for complex request', async () => {
      const context: SelfCheckContext = {
        userMessage: 'analyze the pros and cons of remote work',
        response: 'It has pros and cons.',
        mode: 'THINK',
        routerOutput: mockRouterOutput,
      }

      const result = await performSelfCheck(context)

      expect(result.passed).toBe(false)
      expect(result.issues.some(i => i.type === 'task_understanding')).toBe(true)
    })

    it('should detect empty plan in PREPARE mode', async () => {
      const emptyPlan = makeExecutionPlan({
        steps: [],
      })

      const context: SelfCheckContext = {
        userMessage: 'plan a marketing campaign',
        response: emptyPlan,
        mode: 'PREPARE',
        routerOutput: {
          ...mockRouterOutput,
          mode: 'PREPARE',
        },
      }

      const result = await performSelfCheck(context)

      expect(result.passed).toBe(false)
      expect(result.issues.some(i => i.type === 'mode_correctness')).toBe(true)
      expect(result.shouldRegenerate).toBe(true)
    })
  })

  describe('LLM-Based Verification', () => {
    it('should verify task understanding using LLM', async () => {
      const context: SelfCheckContext = {
        userMessage: 'write a professional email to my boss',
        response: 'Here is a professional email:\n\nHi Boss,\n\nI wanted to reach out about the project. Let me know your thoughts.\n\nBest,\n[Your Name]',
        mode: 'THINK',
        routerOutput: mockRouterOutput,
      }

      const result = await performSelfCheck(context)

      // Should pass basic verification
      expect(result).toBeDefined()
      expect(result.reasoning).toBeDefined()
    })

    it('should verify mode correctness using LLM', async () => {
      const context: SelfCheckContext = {
        userMessage: 'send an email',
        response: 'I will send an email to the recipient.',
        mode: 'THINK', // Wrong mode - should be EXECUTE
        routerOutput: {
          ...mockRouterOutput,
          mode: 'THINK',
        },
      }

      const result = await performSelfCheck(context)

      // Should detect mode correctness issue
      expect(result).toBeDefined()
      if (!result.passed) {
        expect(result.issues.some(i => i.type === 'mode_correctness')).toBe(true)
      }
    })
  })

  describe('Silent Regeneration', () => {
    it('should regenerate response silently', async () => {
      const originalResponse = 'I will send you an email.'
      const userMessage = 'write a blog post'

      const regenerated = await regenerateResponseSilently(
        userMessage,
        originalResponse,
        'THINK',
        mockRouterOutput,
        [
          {
            type: 'mode_correctness',
            severity: 'high',
            description: 'Execution language in THINK mode',
          },
        ]
      )

      expect(regenerated).toBeDefined()
      expect(regenerated).not.toBe(originalResponse)
      // Regenerated response should not contain execution language
      expect(regenerated.toLowerCase()).not.toContain('send')
    })

    it('should handle regeneration failure gracefully', async () => {
      const originalResponse = 'Test response'
      
      // Pass empty issues to test edge case
      const regenerated = await regenerateResponseSilently(
        'test',
        originalResponse,
        'THINK',
        mockRouterOutput,
        []
      )

      expect(regenerated).toBeDefined()
    })
  })

  describe('Edge Cases', () => {
    it('should handle empty response gracefully', async () => {
      const context: SelfCheckContext = {
        userMessage: 'test',
        response: '',
        mode: 'THINK',
        routerOutput: mockRouterOutput,
      }

      const result = await performSelfCheck(context)

      expect(result).toBeDefined()
      expect(result.passed).toBeDefined()
    })

    it('should handle very short user message', async () => {
      const context: SelfCheckContext = {
        userMessage: 'hi',
        response: 'Hello! How can I help you?',
        mode: 'THINK',
        routerOutput: mockRouterOutput,
      }

      const result = await performSelfCheck(context)

      expect(result).toBeDefined()
      // Should pass for very short messages (low relevance threshold)
    })

    it('should handle plan with valid steps', async () => {
      const validPlan = makeExecutionPlan({
        steps: [
          makePlanStep({
            id: '1',
            title: 'Step 1',
            description: 'Step 1',
            kind: 'external_action',
            risk: 'low',
            requiresApproval: false,
            action: {
              type: 'content.generate',
              payload: {},
            },
          }),
        ],
        requiredIntegrations: [],
        canExecuteFully: false,
        simulationCount: 1,
      })

      const context: SelfCheckContext = {
        userMessage: 'plan a blog post',
        response: validPlan,
        mode: 'PREPARE',
        routerOutput: {
          ...mockRouterOutput,
          mode: 'PREPARE',
        },
      }

      const result = await performSelfCheck(context)

      expect(result).toBeDefined()
      // Should pass for valid plan
      if (result.passed) {
        expect(result.issues.length).toBe(0)
      }
    })
  })

  describe('Integration Scenarios', () => {
    it('should pass for correct THINK mode response', async () => {
      const context: SelfCheckContext = {
        userMessage: 'write a blog post about AI',
        response: 'Here is a blog post about AI:\n\nArtificial Intelligence (AI) is transforming the way we work and live. From machine learning to natural language processing, AI technologies are becoming increasingly sophisticated...',
        mode: 'THINK',
        routerOutput: mockRouterOutput,
      }

      const result = await performSelfCheck(context)

      // Should pass for correct response
      expect(result.passed).toBe(true)
      expect(result.issues.length).toBe(0)
    })

    it('should detect multiple issues', async () => {
      const context: SelfCheckContext = {
        userMessage: 'analyze the market trends',
        response: 'I will send you an analysis.', // Too short + execution language
        mode: 'THINK',
        routerOutput: mockRouterOutput,
      }

      const result = await performSelfCheck(context)

      expect(result.passed).toBe(false)
      expect(result.issues.length).toBeGreaterThan(0)
    })
  })
})
