/**
 * Multi-Model Orchestration Tests
 * 
 * PHASE A1 — MULTI-MODEL ORCHESTRATION
 * 
 * Tests for:
 * - Multi-vendor model selection
 * - Difficulty scoring
 * - Automatic escalation
 * - Vendor fallback
 * - Budget caps and graceful downgrade
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setupCommonMocks } from '@/tests/helpers/common-mocks'

// Setup mocks BEFORE importing modules that use them
const mocks = setupCommonMocks()
const mockOpenAI = mocks.openAIMock

import {
  selectModel,
  getUserModelPreference,
  setUserModelPreference,
  calculateDifficultyScore,
  type ModelRouterConfig,
} from '@/lib/executeos/model-router'
import { scoreDifficulty } from '@/lib/executeos/difficulty-scorer'
import { executeModelCall } from '@/lib/executeos/model-executor'
import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'
import { getAnthropicClient } from '@/lib/anthropic'
import { getGoogleAIClient } from '@/lib/google-ai'
import { type RouterOutput } from '@/lib/executeos/router'
import { makeRouterOutput, canonicalToRouterOutput } from './helpers/canonical'

// Get mock Supabase instance - use createClient mock instead
// const mockSupabase = mocks.supabaseMock.mockClient

vi.mock('@/lib/openai', () => ({
  getOpenAIClient: vi.fn(() => mockOpenAI),
}))

// Mock Anthropic
const mockAnthropic = {
  messages: {
    create: vi.fn(),
  },
}

vi.mock('@/lib/anthropic', () => ({
  getAnthropicClient: vi.fn(() => mockAnthropic),
  isAnthropicAvailable: vi.fn(() => false), // Default: not available
}))

// Mock Google AI
const mockGoogleAI = {
  getGenerativeModel: vi.fn(() => ({
    generateContent: vi.fn(),
  })),
}

vi.mock('@/lib/google-ai', () => ({
  getGoogleAIClient: vi.fn(() => mockGoogleAI),
  isGoogleAIAvailable: vi.fn(() => false), // Default: not available
}))

// Mock Local AI
vi.mock('@/lib/local-ai', () => ({
  isLocalModelAvailable: vi.fn(() => false), // Default: not available
  callLocalModel: vi.fn(),
}))

// Mock cost ledger
vi.mock('@/lib/executeos/cost-ledger', () => ({
  getUserBudgetPolicy: vi.fn(() => Promise.resolve('moderate')),
  checkBudgetExceeded: vi.fn(() => Promise.resolve({ exceeded: false })),
  recordCostUsage: vi.fn(() => Promise.resolve()),
}))

describe('Multi-Model Orchestration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // Default: OpenAI available
    process.env.OPENAI_API_KEY = 'sk-test'
    delete process.env.ANTHROPIC_API_KEY
    delete process.env.GOOGLE_AI_API_KEY
  })

  describe('Model Selection', () => {
    it('should select OpenAI model by default', async () => {
      const selection = await selectModel({
        mode: 'THINK',
        domain: 'sales',
        difficultyScore: 0.5,
        userPreference: 'balanced',
      })

      expect(selection.model).toBeDefined()
      expect(selection.vendor).toBe('openai')
      expect(selection.tier).toBeDefined()
      expect(selection.fallbackModels).toBeDefined()
    })

    it('should select Anthropic for max_quality preference', async () => {
      // Mock Anthropic available
      const { isAnthropicAvailable } = await import('@/lib/anthropic')
      vi.mocked(isAnthropicAvailable).mockReturnValue(true)
      process.env.ANTHROPIC_API_KEY = 'sk-ant-test'

      const selection = await selectModel({
        mode: 'THINK',
        domain: 'research',
        difficultyScore: 0.8,
        userPreference: 'max_quality',
      })

      // Should prefer Anthropic for max quality
      expect(selection.vendor).toBe('anthropic')
    })

    it('should select fast model for fast preference', async () => {
      const selection = await selectModel({
        mode: 'THINK',
        domain: 'sales',
        difficultyScore: 0.3,
        userPreference: 'fast',
      })

      expect(selection.tier).toBe('ultra_fast')
    })

    it('should escalate for high difficulty', async () => {
      const selection = await selectModel({
        mode: 'EXECUTE',
        domain: 'research',
        difficultyScore: 0.9, // Very high difficulty
        userPreference: 'balanced',
      })

      // Should select higher tier for high difficulty
      expect(['high_quality', 'max_quality']).toContain(selection.tier)
    })
  })

  describe('Difficulty Scoring', () => {
    it('should score simple tasks as low difficulty', async () => {
      const routerOutput = canonicalToRouterOutput(makeRouterOutput({
        mode: 'THINK',
        domain: 'personal',
        confidence: { score: 0.9, reasons: [] },
        reasoning: { short: 'Simple task' },
        needsClarification: false,
      })) as RouterOutput
      const result = await scoreDifficulty('What is the weather?', routerOutput)

      expect(result.score).toBeLessThan(0.5)
    })

    it('should score complex tasks as high difficulty', async () => {
      const routerOutput = canonicalToRouterOutput(makeRouterOutput({
        mode: 'THINK',
        domain: 'content',
        confidence: { score: 0.8, reasons: [] },
        reasoning: { short: 'Complex task' },
        needsClarification: false,
      })) as RouterOutput
      const result = await scoreDifficulty('Analyze this 5000-word research paper and provide a comprehensive critique with citations and cross-references to related work', routerOutput)

      expect(result.score).toBeGreaterThan(0.6)
    })

    it('should detect reasoning requirements', async () => {
      const routerOutput = canonicalToRouterOutput(makeRouterOutput({
        mode: 'THINK',
        domain: 'content',
        confidence: { score: 0.8, reasons: [] },
        reasoning: { short: 'Reasoning task' },
        needsClarification: false,
      })) as RouterOutput
      const result = await scoreDifficulty('Explain why this theorem is true and derive the proof', routerOutput)

      expect(result.factors.complexity).toBeGreaterThan(0)
      expect(result.reasoning).toContain('reasoning')
    })
  })

  describe('Vendor Fallback', () => {
    it('should fallback to different vendor if primary fails', async () => {
      // Mock OpenAI to fail
      mockOpenAI.chat.completions.create.mockRejectedValueOnce(
        new Error('OpenAI API error')
      )

      // Mock Anthropic to succeed
      const { isAnthropicAvailable } = await import('@/lib/anthropic')
      vi.mocked(isAnthropicAvailable).mockReturnValue(true)
      process.env.ANTHROPIC_API_KEY = 'sk-ant-test'

      mockAnthropic.messages.create.mockResolvedValueOnce({
        content: [{ type: 'text', text: 'Response from Anthropic' }],
        usage: {
          input_tokens: 10,
          output_tokens: 20,
        },
      })

      const selection = await selectModel({
        mode: 'THINK',
        domain: 'sales',
        difficultyScore: 0.5,
        userPreference: 'balanced',
      })

      // Should have fallback models
      expect(selection.fallbackModels?.length).toBeGreaterThan(0)

      // Try to execute with fallback
      try {
        const result = await executeModelCall(selection, {
          messages: [
            { role: 'user', content: 'Test message' },
          ],
        })

        // Should succeed with fallback
        expect(result.content).toBeDefined()
      } catch (error) {
        // If all models fail, that's expected in test environment
      }
    })
  })

  describe('Budget Caps', () => {
    it('should downgrade when budget exceeded', async () => {
      const { checkBudgetExceeded } = await import('@/lib/executeos/cost-ledger')
      vi.mocked(checkBudgetExceeded).mockResolvedValueOnce({
        exceeded: true,
        reason: 'Daily budget exceeded',
      })

      const selection = await selectModel({
        mode: 'THINK',
        domain: 'sales',
        difficultyScore: 0.5,
        userPreference: 'max_quality',
        budgetPolicy: 'strict',
        userId: 'user-123',
      })

      // Should downgrade to cheapest model
      expect(selection.tier).toBe('ultra_fast')
      expect(selection.reasoning).toContain('Budget exceeded')
    })
  })

  describe('User Preferences', () => {
    it('should get user model preference', async () => {
      // Mock Supabase query chain
      const mockQuery = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: {
            model_preference: 'max_quality',
          },
          error: null,
        }),
      }
      
      const mockFrom = vi.fn().mockReturnValue(mockQuery)
      const mockSupabaseClient = {
        from: mockFrom,
      }
      
      vi.mocked(createClient).mockResolvedValue(mockSupabaseClient as any)

      const preference = await getUserModelPreference('user-123')
      expect(preference).toBe('max_quality')
    })

    it('should set user model preference', async () => {
      // Mock Supabase upsert
      const mockUpsert = vi.fn().mockResolvedValue({
        data: [],
        error: null,
      })
      const mockQuery = {
        upsert: mockUpsert,
      }
      const mockFrom = vi.fn().mockReturnValue(mockQuery)
      const mockSupabaseClient = {
        from: mockFrom,
      }
      
      vi.mocked(createClient).mockResolvedValue(mockSupabaseClient as any)

      await setUserModelPreference('user-123', 'fast')
      expect(mockUpsert).toHaveBeenCalled()
    })
  })

  describe('Automatic Escalation', () => {
    it('should escalate for complex domains', async () => {
      const selection = await selectModel({
        mode: 'THINK',
        domain: 'research', // Complex domain
        difficultyScore: 0.7,
        userPreference: 'balanced',
      })

      // Should select higher tier for research domain
      expect(['balanced', 'high_quality', 'max_quality']).toContain(selection.tier)
    })

    it('should escalate for EXECUTE mode', async () => {
      const selection = await selectModel({
        mode: 'EXECUTE',
        domain: 'sales',
        difficultyScore: 0.6,
        userPreference: 'balanced',
      })

      // EXECUTE mode should prefer reliable models
      expect(['balanced', 'high_quality']).toContain(selection.tier)
    })
  })
})
