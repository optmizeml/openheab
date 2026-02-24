/**
 * PHASE 5: Perfect Router (Never Misroutes) Tests
 * 
 * Tests for router verification, misroute detection, and feedback loop.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  verifyRouterOutput,
  getMisrouteStats,
  logRouterAudit,
  type RouterVerificationResult,
} from '../lib/executeos/router-verification'
import { RouterOutput } from '../lib/executeos/router'
import {
  recordRouterFeedback,
  analyzeMisroutePatterns,
  getRouterAccuracy,
  updateRouterPerformanceMetrics,
} from '../lib/executeos/router-feedback'

// Mock dependencies
vi.mock('../lib/openai', () => ({
  getOpenAIClient: vi.fn().mockReturnValue({
    chat: {
      completions: {
        create: vi.fn(),
      },
    },
  }),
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
      order: vi.fn(() => chain), // Supports chaining .select().order()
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

describe('PHASE 5: Router Verification', () => {
  const mockRouterOutput: RouterOutput = {
    mode: 'EXECUTE',
    domain: 'sales',
    actionability: 'requires_external_action',
    confidence: {
      mode: 0.8,
      domain: 0.9,
      actionability: 0.9,
    },
    reasoning: {
      mode: 'User wants to send emails',
      domain: 'Sales domain',
      actionability: 'Requires external action',
    },
    requiresClarification: false,
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Verify Router Output', () => {
    it('should verify EXECUTE routing with low confidence', async () => {
      const lowConfidenceOutput: RouterOutput = {
        ...mockRouterOutput,
        mode: 'EXECUTE',
        confidence: { ...mockRouterOutput.confidence, mode: 0.7 }, // Low confidence
      }

      const { getOpenAIClient } = await import('../lib/openai')
      const mockClient = getOpenAIClient() as any
      mockClient.chat.completions.create.mockResolvedValue({
        choices: [
          {
            message: {
              content: JSON.stringify({
                verified: true,
                verifiedMode: 'THINK',
                confidence: 0.6,
                reasoning: 'Low confidence EXECUTE should default to THINK',
                misrouteDetected: true,
                misrouteReason: 'Low confidence for execution',
                shouldDowngrade: true,
              }),
            },
          },
        ],
      })

      const result = await verifyRouterOutput('Write a sales script', lowConfidenceOutput)

      expect(result.misrouteDetected).toBe(true)
      expect(result.verifiedMode).toBe('THINK')
      expect(result.shouldDowngrade).toBe(true)
    })

    it('should verify THINK routing with execution keywords', async () => {
      const thinkOutput: RouterOutput = {
        ...mockRouterOutput,
        mode: 'THINK',
        confidence: { ...mockRouterOutput.confidence, mode: 0.9 },
      }

      const { getOpenAIClient } = await import('../lib/openai')
      const mockClient = getOpenAIClient() as any
      mockClient.chat.completions.create.mockResolvedValue({
        choices: [
          {
            message: {
              content: JSON.stringify({
                verified: true,
                verifiedMode: 'THINK',
                confidence: 0.95,
                reasoning: 'Content generation, not execution',
                misrouteDetected: false,
              }),
            },
          },
        ],
      })

      const result = await verifyRouterOutput('Write me a script', thinkOutput)

      expect(result.misrouteDetected).toBe(false)
      expect(result.verifiedMode).toBe('THINK')
    })

    it('should default to THINK on verification error for EXECUTE', async () => {
      const executeOutput: RouterOutput = {
        ...mockRouterOutput,
        mode: 'EXECUTE',
        confidence: { ...mockRouterOutput.confidence, mode: 0.7 },
      }

      const { getOpenAIClient } = await import('../lib/openai')
      const mockClient = getOpenAIClient() as any
      mockClient.chat.completions.create.mockRejectedValue(new Error('API Error'))

      const result = await verifyRouterOutput('Write a script', executeOutput)

      // Should default to THINK on error for low-confidence EXECUTE
      expect(result.verifiedMode).toBe('THINK')
      expect(result.misrouteDetected).toBe(true)
    })

    it('should trust THINK routing on verification error', async () => {
      const thinkOutput: RouterOutput = {
        ...mockRouterOutput,
        mode: 'THINK',
        confidence: { ...mockRouterOutput.confidence, mode: 0.9 },
      }

      const { getOpenAIClient } = await import('../lib/openai')
      const mockClient = getOpenAIClient() as any
      mockClient.chat.completions.create.mockRejectedValue(new Error('API Error'))

      const result = await verifyRouterOutput('Write a script', thinkOutput)

      // Should trust original THINK routing (safe)
      expect(result.verifiedMode).toBe('THINK')
      expect(result.misrouteDetected).toBe(false)
    })
  })

  describe('Misroute Detection', () => {
    it('should detect THINK to EXECUTE misroute', async () => {
      const thinkOutput: RouterOutput = {
        ...mockRouterOutput,
        mode: 'THINK',
        confidence: { ...mockRouterOutput.confidence, mode: 0.9 },
      }

      const { getOpenAIClient } = await import('../lib/openai')
      const mockClient = getOpenAIClient() as any
      mockClient.chat.completions.create.mockResolvedValue({
        choices: [
          {
            message: {
              content: JSON.stringify({
                verified: true,
                verifiedMode: 'EXECUTE',
                confidence: 0.95,
                reasoning: 'User wants execution',
                misrouteDetected: true,
              }),
            },
          },
        ],
      })

      const result = await verifyRouterOutput('Send emails to 100 leads', thinkOutput)

      expect(result.misrouteDetected).toBe(true)
      expect(result.verifiedMode).toBe('EXECUTE')
    })

    it('should detect EXECUTE to THINK misroute', async () => {
      const executeOutput: RouterOutput = {
        ...mockRouterOutput,
        mode: 'EXECUTE',
        confidence: { ...mockRouterOutput.confidence, mode: 0.7 },
      }

      const { getOpenAIClient } = await import('../lib/openai')
      const mockClient = getOpenAIClient() as any
      mockClient.chat.completions.create.mockResolvedValue({
        choices: [
          {
            message: {
              content: JSON.stringify({
                verified: true,
                verifiedMode: 'THINK',
                confidence: 0.9,
                reasoning: 'Content generation, not execution',
                misrouteDetected: true,
                misrouteReason: 'Write keyword indicates content generation',
                shouldDowngrade: true,
              }),
            },
          },
        ],
      })

      const result = await verifyRouterOutput('Write a sales script', executeOutput)

      expect(result.misrouteDetected).toBe(true)
      expect(result.verifiedMode).toBe('THINK')
      expect(result.shouldDowngrade).toBe(true)
    })
  })

  describe('Router Feedback', () => {
    it('should record router feedback', async () => {
      const feedback = {
        userId: 'test-user',
        message: 'Write a script',
        originalRouting: {
          ...mockRouterOutput,
          mode: 'EXECUTE' as const,
        } as RouterOutput,
        userCorrection: 'THINK' as const,
        wasCorrect: false,
        feedbackReason: 'Should be THINK mode',
      }

      await recordRouterFeedback(feedback)

      // Should not throw
      expect(true).toBe(true)
    })

    it('should analyze misroute patterns', async () => {
      const patterns = await analyzeMisroutePatterns('test-user')

      expect(Array.isArray(patterns)).toBe(true)
      // Patterns should be sorted by frequency
      if (patterns.length > 1) {
        expect(patterns[0].frequency).toBeGreaterThanOrEqual(patterns[1].frequency)
      }
    })

    it('should get router accuracy', async () => {
      const accuracy = await getRouterAccuracy('test-user')

      expect(accuracy).toHaveProperty('totalRoutes')
      expect(accuracy).toHaveProperty('correctRoutes')
      expect(accuracy).toHaveProperty('misroutes')
      expect(accuracy).toHaveProperty('accuracy')
      expect(accuracy.accuracy).toBeGreaterThanOrEqual(0)
      expect(accuracy.accuracy).toBeLessThanOrEqual(1)
    })
  })

  describe('Edge Cases', () => {
    it('should handle ambiguous messages conservatively', async () => {
      const ambiguousOutput: RouterOutput = {
        ...mockRouterOutput,
        mode: 'EXECUTE',
        confidence: { ...mockRouterOutput.confidence, mode: 0.6 }, // Very low
      }

      const { getOpenAIClient } = await import('../lib/openai')
      const mockClient = getOpenAIClient() as any
      mockClient.chat.completions.create.mockResolvedValue({
        choices: [
          {
            message: {
              content: JSON.stringify({
                verified: true,
                verifiedMode: 'THINK',
                confidence: 0.5,
                reasoning: 'Ambiguous - defaulting to safe mode',
                misrouteDetected: true,
                shouldDowngrade: true,
              }),
            },
          },
        ],
      })

      const result = await verifyRouterOutput('Do something', ambiguousOutput)

      // Should default to THINK for ambiguous low-confidence EXECUTE
      expect(result.verifiedMode).toBe('THINK')
      expect(result.shouldDowngrade).toBe(true)
    })

    it('should handle high-confidence EXECUTE correctly', async () => {
      const highConfidenceOutput: RouterOutput = {
        ...mockRouterOutput,
        mode: 'EXECUTE',
        confidence: { ...mockRouterOutput.confidence, mode: 0.98 }, // Very high
      }

      const result = await verifyRouterOutput('Send emails to 100 leads', highConfidenceOutput)

      // High confidence EXECUTE should be trusted
      expect(result.verified).toBe(true)
      expect(result.misrouteDetected).toBe(false)
    })
  })
})
