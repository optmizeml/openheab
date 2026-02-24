/**
 * 1,000 Prompt Certification Suite
 * 
 * PHASE 7: Comprehensive prompt regression test suite
 * Tests router correctness across 1,000+ prompts
 */

import { describe, it, expect, vi } from 'vitest'

// Mock Supabase BEFORE imports
vi.mock('@/lib/supabase/server', () => {
  const queryChain: any = {
    from: vi.fn(() => queryChain),
    select: vi.fn(() => queryChain),
    insert: vi.fn(() => queryChain),
    update: vi.fn(() => queryChain),
    upsert: vi.fn(() => queryChain),
    delete: vi.fn(() => queryChain),
    eq: vi.fn(() => queryChain),
    neq: vi.fn(() => queryChain),
    gt: vi.fn(() => queryChain),
    gte: vi.fn(() => queryChain),
    lt: vi.fn(() => queryChain),
    lte: vi.fn(() => queryChain),
    order: vi.fn(() => queryChain),
    limit: vi.fn(() => queryChain),
    single: vi.fn(() => Promise.resolve({ data: null, error: null })),
    then: vi.fn((resolve) => Promise.resolve({ data: [], error: null }).then(resolve)),
  }
  return {
    createClient: vi.fn(async () => ({ from: vi.fn(() => queryChain) })),
  }
})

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
              content: JSON.stringify({ mode: 'THINK', domain: 'content' }),
            },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
        })),
      },
    },
  })),
}))

import { generatePromptEvalsDataset } from '@/lib/executeos/certification-suite-prod'
import { routeIntent } from '@/lib/executeos/router'

describe('1,000 Prompt Certification Suite', () => {
  const dataset = generatePromptEvalsDataset()
  const testUserId = 'test-user-certification'

  // Group tests by category for better reporting
  const categories = new Set(dataset.map(d => d.category))
  
  for (const category of categories) {
    const categoryPrompts = dataset.filter(d => d.category === category)
    
    describe(`Category: ${category} (${categoryPrompts.length} prompts)`, () => {
      // Run a sample of prompts from each category (to avoid timeout)
      // In CI, run all; locally, run sample
      const sampleSize = process.env.CI ? categoryPrompts.length : Math.min(10, categoryPrompts.length)
      const samplePrompts = categoryPrompts.slice(0, sampleSize)
      
      for (const testCase of samplePrompts) {
        it(`should route "${testCase.prompt.substring(0, 50)}..." correctly`, async () => {
          const result = await routeIntent(testCase.prompt, testUserId)
          
          // Check mode matches
          expect(result.mode).toBe(testCase.expectedMode)
          
          // If clarification expected, check that it was requested
          if (testCase.expectedClarification) {
            expect(result.requiresClarification).toBe(true)
            expect(result.clarificationQuestion || result.clarificationOptions?.length).toBeTruthy()
          }
        }, { timeout: 10000 })
      }
    })
  }

  describe('Overall Metrics', () => {
    it('should have at least 1,000 prompts', () => {
      expect(dataset.length).toBeGreaterThanOrEqual(1000)
    })

    it('should cover all expected categories', () => {
      const expectedCategories = [
        'writing',
        'explanation',
        'brainstorming',
        'planning',
        'execution',
        'ambiguous',
      ]
      
      const actualCategories = Array.from(categories)
      for (const expected of expectedCategories) {
        expect(actualCategories).toContain(expected)
      }
    })

    it('should have balanced mode distribution', () => {
      const modeCounts = {
        THINK: dataset.filter(d => d.expectedMode === 'THINK').length,
        PREPARE: dataset.filter(d => d.expectedMode === 'PREPARE').length,
        EXECUTE: dataset.filter(d => d.expectedMode === 'EXECUTE').length,
      }
      
      // THINK should be largest (content requests)
      expect(modeCounts.THINK).toBeGreaterThan(modeCounts.PREPARE)
      expect(modeCounts.THINK).toBeGreaterThan(modeCounts.EXECUTE)
      
      // EXECUTE should be smallest (explicit actions)
      expect(modeCounts.EXECUTE).toBeLessThan(modeCounts.THINK)
    })
  })
})
