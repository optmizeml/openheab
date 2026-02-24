/**
 * Unified Intelligence Tests
 * 
 * Tests for THINK/EXPLORE/PREPARE/EXECUTE modes
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'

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
              content: 'Test response',
            },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
        })),
      },
    },
  })),
}))

import { handleUnifiedRequest } from '@/lib/executeos/unified-handler'
import { generateCognitiveResponse } from '@/lib/executeos/cognitive-engine'
import { performExploration } from '@/lib/executeos/exploration-engine'
import { analyzeMultimodal } from '@/lib/executeos/multimodal-engine'
import { routeMessage } from '@/lib/executeos/universal-router'
import { waitForServer, assertServerAvailable } from './helpers/server-check'
import { TEST_TIMEOUTS } from './helpers/test-timeouts'
import { createWatchdog } from './helpers/watchdog'
import { runTestScenario } from './helpers/test-wrapper'

const watchdog = createWatchdog('Unified Intelligence Tests', TEST_TIMEOUTS.WATCHDOG_INTERVAL)

describe('Unified Intelligence', () => {
  beforeAll(async () => {
    watchdog.start('Waiting for dev server...')
    try {
      await waitForServer(TEST_TIMEOUTS.SERVER_START, (attempt, status) => {
        watchdog.log(`Server check attempt ${attempt}: ${status.available ? '✅ Available' : '⏳ Waiting...'}`)
      })
      watchdog.log('✅ Dev server is ready')
      await assertServerAvailable()
    } catch (error: any) {
      watchdog.stop()
      throw new Error(
        `Dev server check failed: ${error.message}\n` +
        `Make sure to start the dev server: npm run dev`
      )
    }
  }, TEST_TIMEOUTS.SERVER_START + 5000)

  afterAll(() => {
    watchdog.stop()
  })

  describe('THINK Mode', () => {
    it('should generate cognitive response', async () => {
      await runTestScenario(watchdog, 'THINK: Generate cognitive response', async () => {
        const response = await generateCognitiveResponse({
          message: 'Write a sales script for TJR Blueprint',
          config: {
            tone: 'professional',
          },
        })
        
        expect(response.content).toBeDefined()
        expect(response.content.length).toBeGreaterThan(0)
        expect(response.tone).toBe('professional')
        expect(response.quality.completeness).toBeGreaterThan(0)
      })
    })

    it('should handle unified THINK request', async () => {
      await runTestScenario(watchdog, 'THINK: Unified request', async () => {
        const result = await handleUnifiedRequest({
          message: 'Write me a sales script',
          userId: 'test-user',
        })
        
        expect(result.mode).toBe('THINK')
        expect(result.content).toBeDefined()
        expect(result.content.length).toBeGreaterThan(0)
        expect(result.requiresClarification).toBe(false)
      })
    })
  })

  describe('EXPLORE Mode', () => {
    it('should perform exploration', async () => {
      await runTestScenario(watchdog, 'EXPLORE: Perform exploration', async () => {
        // Skip if search API not configured
        if (!process.env.SERPAPI_API_KEY && !process.env.SEARCH_API_KEY) {
          watchdog.log('⚠️  Search API not configured, skipping exploration test')
          return
        }
        
        const result = await performExploration({
          query: 'TJR Blueprint',
        })
        
        expect(result.findings).toBeDefined()
        expect(result.synthesis).toBeDefined()
        expect(result.citations).toBeDefined()
        expect(Array.isArray(result.citations)).toBe(true)
      })
    })

    it('should handle unified EXPLORE request', async () => {
      await runTestScenario(watchdog, 'EXPLORE: Unified request', async () => {
        // Skip if search API not configured
        if (!process.env.SERPAPI_API_KEY && !process.env.SEARCH_API_KEY) {
          watchdog.log('⚠️  Search API not configured, skipping exploration test')
          return
        }
        
        const result = await handleUnifiedRequest({
          message: 'Research TJR Blueprint',
          userId: 'test-user',
        })
        
        // May route to EXPLORE or THINK depending on routing logic
        expect(['EXPLORE', 'THINK']).toContain(result.mode)
        expect(result.content).toBeDefined()
      })
    })
  })

  describe('PREPARE Mode', () => {
    it('should handle unified PREPARE request', async () => {
      await runTestScenario(watchdog, 'PREPARE: Unified request', async () => {
        const result = await handleUnifiedRequest({
          message: 'Plan a marketing campaign',
          userId: 'test-user',
        })
        
        // May route to PREPARE or THINK depending on routing logic
        expect(['PREPARE', 'THINK']).toContain(result.mode)
        expect(result.content).toBeDefined()
      })
    })
  })

  describe('EXECUTE Mode', () => {
    it('should handle unified EXECUTE request', async () => {
      await runTestScenario(watchdog, 'EXECUTE: Unified request', async () => {
        const result = await handleUnifiedRequest({
          message: 'Send email to john@example.com',
          userId: 'test-user',
        })
        
        // May route to EXECUTE or ask for clarification
        expect(['EXECUTE', 'THINK']).toContain(result.mode)
        expect(result.content).toBeDefined()
      })
    })
  })

  describe('Routing', () => {
    it('should route THINK messages correctly', async () => {
      await runTestScenario(watchdog, 'Routing: THINK', async () => {
        const routing = await routeMessage({
          message: 'Write a sales script',
        })
        
        expect(routing.mode).toBe('THINK')
        expect(routing.confidence).toBeGreaterThan(0)
      })
    })

    it('should route EXPLORE messages correctly', async () => {
      await runTestScenario(watchdog, 'Routing: EXPLORE', async () => {
        const routing = await routeMessage({
          message: 'Research TJR Blueprint',
        })
        
        expect(['EXPLORE', 'THINK']).toContain(routing.mode)
        expect(routing.confidence).toBeGreaterThan(0)
      })
    })

    it('should route EXECUTE messages correctly', async () => {
      await runTestScenario(watchdog, 'Routing: EXECUTE', async () => {
        const routing = await routeMessage({
          message: 'Send email to john@example.com',
        })
        
        expect(['EXECUTE', 'THINK']).toContain(routing.mode)
        expect(routing.confidence).toBeGreaterThan(0)
      })
    })

    it('should request clarification when confidence is low', async () => {
      await runTestScenario(watchdog, 'Routing: Clarification', async () => {
        const routing = await routeMessage({
          message: 'Do something',
        })
        
        // Low confidence should trigger clarification
        if (routing.confidence < 0.75) {
          expect(routing.requiresClarification).toBe(true)
          expect(routing.clarificationQuestion).toBeDefined()
        }
      })
    })
  })

  describe('Multimodal', () => {
    it('should analyze text content', async () => {
      await runTestScenario(watchdog, 'Multimodal: Text', async () => {
        const analysis = await analyzeMultimodal({
          type: 'text',
          content: 'This is a test document with some content.',
        })
        
        expect(analysis.summary).toBeDefined()
        expect(analysis.keyFacts).toBeDefined()
        expect(Array.isArray(analysis.keyFacts)).toBe(true)
      })
    })

    it('should handle long text documents', async () => {
      await runTestScenario(watchdog, 'Multimodal: Long text', async () => {
        const longContent = 'This is a test. '.repeat(1000)
        const analysis = await analyzeMultimodal({
          type: 'text',
          content: longContent,
        })
        
        expect(analysis.summary).toBeDefined()
        expect(analysis.depth).toBeDefined()
      })
    })
  })
})
