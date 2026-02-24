/**
 * Model Router + Cost Intelligence Tests
 * 
 * Tests for PHASE 15 — MODEL ROUTER + COST INTELLIGENCE
 * 
 * Tests for:
 * - Model selection based on mode, domain, difficulty, preference
 * - Budget checking and downgrade
 * - Cost tracking
 * - User preferences
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  selectModel,
  getUserModelPreference,
  calculateDifficultyScore,
  recordModelUsage,
  getModelForCall,
  type ModelRouterConfig,
} from '@/lib/executeos/model-router'
import {
  recordCostUsage,
  getUserBudgetPolicy,
  checkBudgetExceeded,
  getBudgetStatus,
  getCostSummary,
  getCostForModel,
  type CostUsage,
} from '@/lib/executeos/cost-ledger'
import { createClient } from '@/lib/supabase/server'
import { type RouterOutput } from '@/lib/executeos/router'
import { makeRouterOutput, canonicalToRouterOutput } from './helpers/canonical'

// Mock Supabase with full chain support
vi.mock('@/lib/supabase/server', () => {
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
  // Create a shared mockFrom function that can be accessed in tests
  const mockFrom = vi.fn(() => queryChain)
  
  return {
    createClient: vi.fn(async () => ({
      from: mockFrom,
    })),
  }
})

// Get the mock instance for use in tests
let mockSupabase: any
let queryChain: any
let mockFrom: any

describe('Model Router + Cost Intelligence', () => {
  const testUserId = 'user-123'

  beforeEach(async () => {
    vi.clearAllMocks()
    // Get the mock instance
    const { createClient } = await import('@/lib/supabase/server')
    mockSupabase = await createClient() as any
    queryChain = mockSupabase.from() // Get the query chain instance
    mockFrom = mockSupabase.from // Get the from function (shared across all clients)
  })

  describe('Model Selection', () => {
    it('should select fast model for THINK mode with fast preference', async () => {
      const config: ModelRouterConfig = {
        mode: 'THINK',
        domain: 'general',
        difficultyScore: 0.3,
        userPreference: 'fast',
      }

      const selection = await selectModel(config)

      expect(selection.model).toBe('gpt-4o-mini')
      expect(selection.tier).toBe('ultra_fast')
    })

    it('should select high quality model for EXECUTE mode with high difficulty', async () => {
      const config: ModelRouterConfig = {
        mode: 'EXECUTE',
        domain: 'research',
        difficultyScore: 0.9,
        userPreference: 'max_quality',
      }

      const selection = await selectModel(config)

      // Should NOT be the fast/cheap model
      expect(selection.model).not.toBe('gpt-4o-mini')
      // Should be one of the high-quality models
      expect(['gpt-4o', 'gpt-4-turbo', 'gpt-4']).toContain(selection.model)
      expect(['balanced', 'high_quality', 'max_quality']).toContain(selection.tier)
    })

    it('should downgrade when budget exceeded', async () => {
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
        data: [{ cost: 10000 }], // Exceeded monthly budget
        error: null,
      }).then(resolve))

      const config: ModelRouterConfig = {
        mode: 'THINK',
        domain: 'general',
        difficultyScore: 0.5,
        budgetPolicy: 'strict',
        userId: testUserId,
      }

      const selection = await selectModel(config)

      expect(selection.model).toBe('gpt-4o-mini')
      expect(selection.reasoning).toContain('Budget exceeded')
    })

    it('should select balanced model by default', async () => {
      const config: ModelRouterConfig = {
        mode: 'THINK',
        domain: 'general',
        difficultyScore: 0.5,
        userPreference: 'balanced',
      }

      const selection = await selectModel(config)

      expect(selection.model).toBeDefined()
      expect(selection.tier).toBeDefined()
    })
  })

  describe('Difficulty Score', () => {
    it('should calculate difficulty score', async () => {
      const score = await calculateDifficultyScore(
        'Simple task',
        'general',
        undefined
      )

      expect(score).toBeGreaterThanOrEqual(0)
      expect(score).toBeLessThanOrEqual(1)
    })

    it('should increase difficulty for complex domains', async () => {
      const simpleScore = await calculateDifficultyScore('Task', 'general', undefined)
      const complexScore = await calculateDifficultyScore('Task', 'research', undefined)

      expect(complexScore).toBeGreaterThanOrEqual(simpleScore)
    })

    it('should increase difficulty for high risk tasks', async () => {
      const routerOutput = canonicalToRouterOutput(makeRouterOutput({
        mode: 'EXECUTE',
        domain: 'admin',
        confidence: { score: 0.8, reasons: [] },
        reasoning: { short: 'High risk' },
        needsClarification: false,
        risk: { level: 'high', reasons: [] },
      })) as RouterOutput

      const score = await calculateDifficultyScore('Task', 'general', routerOutput)

      expect(score).toBeGreaterThan(0.5)
    })
  })

  describe('Cost Tracking', () => {
    it('should record cost usage', async () => {
      // recordCostUsage calls: supabase.from('cost_ledger').insert(...)
      // This returns queryChain, and insert() is called on it
      // The insert() call returns the chain, which resolves via then()
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))

      const usage: CostUsage = {
        model: 'gpt-4o-mini',
        inputTokens: 1000,
        outputTokens: 500,
        cost: 0.15,
        runId: 'run-123',
      }

      await recordCostUsage(testUserId, usage)

      // recordCostUsage creates a new client via createClient(), which returns a new mockSupabase instance
      // The new instance uses the same mockFrom function, but we can't easily verify it was called
      // Instead, we verify the actual behavior: that insert was called with the correct data
      // Verify insert was called on the queryChain
      expect(queryChain.insert).toHaveBeenCalled()
      // Verify the insert was called with the correct data structure
      expect(queryChain.insert).toHaveBeenCalledWith(expect.objectContaining({
        user_id: testUserId,
        model: 'gpt-4o-mini',
        input_tokens: 1000,
        output_tokens: 500,
        cost: 0.15,
        run_id: 'run-123',
      }))
    })

    it('should record model usage', async () => {
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))

      await recordModelUsage(testUserId, 'gpt-4o-mini', 1000, 500, 'run-123')

      expect(queryChain.insert).toHaveBeenCalled()
    })
  })

  describe('Budget Management', () => {
    it('should check budget exceeded for strict policy', async () => {
      // Mock getBudgetStatus calls - first get policy, then get daily/monthly costs
      queryChain.single.mockResolvedValueOnce({
        data: { budget_policy: 'strict' },
        error: null,
      })
      // Mock daily cost query
      queryChain.then
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
          data: [{ cost: 1000 }], // Daily limit reached
          error: null,
        }).then(resolve))
        // Mock monthly cost query
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
          data: [{ cost: 5000 }], // Monthly cost
          error: null,
        }).then(resolve))

      const result = await checkBudgetExceeded(testUserId, 'strict')

      expect(result.exceeded).toBe(true)
      expect(result.reason).toContain('Daily budget')
    }, 10000) // Increase timeout

    it('should not exceed for unlimited policy', async () => {
      const result = await checkBudgetExceeded(testUserId, 'unlimited')

      expect(result.exceeded).toBe(false)
    })

    it('should get budget status', async () => {
      // Mock getBudgetStatus - first get policy, then get daily/monthly costs
      queryChain.single.mockResolvedValueOnce({
        data: { budget_policy: 'moderate' },
        error: null,
      })
      // Mock daily cost query (sum of costs for today)
      queryChain.then
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
          data: [{ cost: 100 }],
          error: null,
        }).then(resolve))
        // Mock monthly cost query (sum of costs for this month)
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
          data: [{ cost: 500 }],
          error: null,
        }).then(resolve))

      const status = await getBudgetStatus(testUserId)

      expect(status.policy).toBe('moderate')
      expect(status.dailySpent).toBe(100)
      expect(status.monthlySpent).toBe(500)
      expect(status.exceeded).toBe(false)
    })
  })

  describe('Cost Summary', () => {
    it('should get cost summary', async () => {
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
        data: [
          {
            model: 'gpt-4o-mini',
            input_tokens: 1000,
            output_tokens: 500,
            cost: 0.15,
          },
          {
            model: 'gpt-4o',
            input_tokens: 2000,
            output_tokens: 1000,
            cost: 5.0,
          },
        ],
        error: null,
      }).then(resolve))

      const summary = await getCostSummary(testUserId, 'month')

      expect(summary.totalCost).toBe(5.15)
      expect(summary.totalTokens).toBe(4500)
      expect(summary.modelBreakdown['gpt-4o-mini']).toBeDefined()
      expect(summary.modelBreakdown['gpt-4o']).toBeDefined()
    })
  })

  describe('Model Cost', () => {
    it('should get cost for model', () => {
      expect(getCostForModel('gpt-4o-mini')).toBe(0.15)
      expect(getCostForModel('gpt-4o')).toBe(2.50)
      expect(getCostForModel('gpt-4-turbo')).toBe(10.00)
      expect(getCostForModel('gpt-4')).toBe(30.00)
    })
  })

  describe('Integration', () => {
    it('should get model for call with full context', async () => {
      const routerOutput = canonicalToRouterOutput(makeRouterOutput({
        mode: 'THINK',
        domain: 'content',
        confidence: { score: 0.8, reasons: [] },
        reasoning: { short: 'Test' },
        needsClarification: false,
        risk: { level: 'low', reasons: [] },
      })) as RouterOutput

      const model = await getModelForCall('THINK', 'general', 'Simple task', routerOutput, testUserId)

      expect(model).toBeDefined()
      expect(['gpt-4o-mini', 'gpt-4o', 'gpt-4-turbo', 'gpt-4']).toContain(model)
    })

    it('should never fail when router fails (fallback to THINK)', async () => {
      // Even if model selection fails, should return a valid model
      const model = await getModelForCall('THINK', 'general', 'Task', undefined, undefined)

      expect(model).toBeDefined()
      expect(model).toBe('gpt-4o-mini') // Default fallback
    })
  })
})
