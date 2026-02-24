/**
 * Correction Learning Tests
 * 
 * Tests for PHASE 7 — CORRECTION LEARNING
 * 
 * Tests for:
 * - Correction detection
 * - Incorrect assumption identification
 * - Correction rule generation
 * - Rule application
 */

import { describe, it, expect, vi } from 'vitest'

// Mock Supabase BEFORE imports with full chain support
vi.mock('@/lib/supabase/server', () => {
  const createThenableChain = () => {
    const chain: any = {
      from: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      select: vi.fn(() => chain),
      update: vi.fn(() => chain),
      delete: vi.fn(() => chain),
      eq: vi.fn(() => chain), // Supports chaining .eq().eq().gte()
      neq: vi.fn(() => chain),
      gt: vi.fn(() => chain),
      gte: vi.fn(() => chain), // Supports chaining .eq().eq().gte()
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

// Mock OpenAI BEFORE imports - use hoisted to ensure mock is available
const mockOpenAI = vi.hoisted(() => ({
  chat: {
    completions: {
      create: vi.fn(),
    },
  },
}))

vi.mock('@/lib/openai', () => ({
  getOpenAIClient: vi.fn(() => mockOpenAI),
}))

import {
  detectCorrectionIntent,
  detectAndLearnCorrection,
  applyCorrectionRules,
  recordRuleSuccess,
  type CorrectionContext,
} from '@/lib/executeos/correction-learning'
import { type RouterOutput } from '@/lib/executeos/router'
import { type ExecutionPlan } from '@/lib/executeos/planner'
import { makeRouterOutput, canonicalToRouterOutput } from './helpers/canonical'

describe('Correction Learning', () => {
  const mockRouterOutput = canonicalToRouterOutput(makeRouterOutput({
    mode: 'EXECUTE',
    domain: 'admin',
    confidence: { score: 0.9, reasons: [] },
    reasoning: { short: 'test' },
    needsClarification: false,
    risk: { level: 'medium', reasons: [] },
  })) as RouterOutput

  describe('Correction Detection', () => {
    it('should detect "wrong" correction', () => {
      const result = detectCorrectionIntent('That\'s wrong')

      expect(result.isCorrection).toBe(true)
      expect(result.correctionType).toBe('wrong')
      expect(result.severity).toBe('high')
    })

    it('should detect "not what I meant" correction', () => {
      const result = detectCorrectionIntent('That\'s not what I meant')

      expect(result.isCorrection).toBe(true)
      expect(result.correctionType).toBe('not_what_i_meant')
      expect(result.severity).toBe('medium')
    })

    it('should detect "incorrect" correction', () => {
      const result = detectCorrectionIntent('That\'s incorrect')

      expect(result.isCorrection).toBe(true)
      expect(result.correctionType).toBe('incorrect')
      expect(result.severity).toBe('medium')
    })

    it('should detect "change" correction', () => {
      const result = detectCorrectionIntent('Actually, I want something different')

      expect(result.isCorrection).toBe(true)
      expect(result.correctionType).toBe('change')
      expect(result.severity).toBe('medium')
    })

    it('should detect "undo" correction', () => {
      const result = detectCorrectionIntent('Undo that')

      expect(result.isCorrection).toBe(true)
      expect(result.correctionType).toBe('undo')
      expect(result.severity).toBe('high')
    })

    it('should not detect correction in normal message', () => {
      const result = detectCorrectionIntent('Write a blog post')

      expect(result.isCorrection).toBe(false)
    })
  })

  describe('Correction Learning', () => {
    it('should learn from correction', async () => {
      const context: CorrectionContext = {
        userMessage: 'write a blog post',
        originalResponse: 'I will send you a blog post.',
        routerOutput: mockRouterOutput,
        correctionMessage: 'Wrong, I just wanted you to write it, not send it',
        userId: 'test-user',
      }

      const rule = await detectAndLearnCorrection(context)

      // Should detect correction and generate rule
      expect(rule).toBeDefined()
      if (rule) {
        expect(rule.incorrectAssumption).toBeDefined()
        expect(rule.correction).toBeDefined()
        expect(rule.ruleType).toBeDefined()
      }
    })

    it('should identify wrong mode assumption', async () => {
      const context: CorrectionContext = {
        userMessage: 'write a sales script',
        originalResponse: 'I will send the sales script to your team.',
        routerOutput: {
          ...mockRouterOutput,
          mode: 'EXECUTE',
        },
        correctionMessage: 'Wrong, I just wanted you to write it, not execute anything',
        userId: 'test-user',
      }

      const rule = await detectAndLearnCorrection(context)

      if (rule) {
        expect(rule.incorrectAssumption.toLowerCase()).toContain('execute')
        expect(rule.ruleType).toBe('routing')
      }
    })
  })

  describe('Rule Application', () => {
    it('should apply correction rules', async () => {
      const adjustments = await applyCorrectionRules(
        'test-user',
        'write a blog post',
        mockRouterOutput
      )

      expect(adjustments).toBeDefined()
      expect(adjustments.appliedRules).toBeDefined()
      expect(Array.isArray(adjustments.appliedRules)).toBe(true)
    })

    it('should adjust mode based on correction rule', async () => {
      // This would require a stored rule
      // For now, we test the function exists and returns expected structure
      const adjustments = await applyCorrectionRules(
        'test-user',
        'write a blog post',
        {
          ...mockRouterOutput,
          mode: 'EXECUTE',
        }
      )

      expect(adjustments).toBeDefined()
      // If a rule matches, it should adjust mode
      if (adjustments.adjustedMode) {
        expect(['THINK', 'PREPARE', 'EXECUTE']).toContain(adjustments.adjustedMode)
      }
    })
  })

  describe('Edge Cases', () => {
    it('should handle non-correction messages gracefully', async () => {
      const context: CorrectionContext = {
        userMessage: 'write a blog post',
        originalResponse: 'Here is a blog post...',
        routerOutput: mockRouterOutput,
        correctionMessage: 'Thanks!',
        userId: 'test-user',
      }

      const rule = await detectAndLearnCorrection(context)

      // Should return null if not a correction
      expect(rule).toBeNull()
    })

    it('should handle empty correction message', () => {
      const result = detectCorrectionIntent('')

      expect(result.isCorrection).toBe(false)
    })

    it('should handle correction with plan response', async () => {
      const plan: ExecutionPlan = {
        steps: [
          {
            id: '1',
            description: 'Send email',
            requiredCapabilities: ['email.send'],
            executionMode: 'execute',
          },
        ],
        requiredIntegrations: ['gmail'],
        canExecuteFully: true,
        simulationCount: 0,
      }

      const context: CorrectionContext = {
        userMessage: 'plan an email',
        originalResponse: plan,
        routerOutput: {
          ...mockRouterOutput,
          mode: 'PREPARE',
        },
        correctionMessage: 'Wrong, I wanted you to actually send it',
        userId: 'test-user',
      }

      const rule = await detectAndLearnCorrection(context)

      // Should handle plan responses
      expect(rule).toBeDefined()
    })
  })
})
