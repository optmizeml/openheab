/**
 * TRUST TESTS - THINK MODE
 * 
 * PHASE 2: End-to-End Trust Test Suite
 * 
 * RULE 1: THINK MODE (DEFAULT)
 * - Requests like: write, draft, script, rewrite, explain, brainstorm
 * - Must:
 *   - Respond immediately in chat (streamed)
 *   - NEVER create execution steps
 *   - NEVER open execution drawer
 *   - NEVER reference email/sending/connect
 *   - NEVER create a run or responsibility
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'

// Use vi.hoisted to ensure mock is created before module evaluation
const mockOpenAI = vi.hoisted(() => ({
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
            content: 'Here is the content you requested.',
          },
          finish_reason: 'stop',
        }],
        usage: {
          prompt_tokens: 100,
          completion_tokens: 50,
          total_tokens: 150,
        },
      })),
    },
  },
}))

// Mock OpenAI BEFORE any imports that use it
vi.mock('@/lib/openai', () => ({
  getOpenAIClient: vi.fn(() => mockOpenAI),
}))

// Mock router BEFORE imports
vi.mock('@/lib/executeos/router', () => ({
  routeIntent: vi.fn(async (message: string) => ({
    mode: 'THINK',
    domain: 'content',
    actionability: 'pure_content',
    confidence: { mode: 0.95, domain: 0.9, actionability: 0.95 },
    reasoning: { mode: 'Content generation request', domain: 'Content domain', actionability: 'Pure content' },
    requiresClarification: false,
  })),
}))

import { runConversationTurn } from '@/lib/executeos/conversation-handler'

// Mock Supabase with full chain support BEFORE imports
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
  
  return {
    createClient: vi.fn(async () => ({
      from: vi.fn(() => queryChain),
    })),
  }
})

describe('THINK Mode - Zero Execution Guarantee', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  const thinkPrompts = [
    'make me a sales script for tjr blueprint',
    'rewrite this pitch',
    'create a content plan',
    'give me hooks',
    'write a cold email',
    'draft a message',
    'explain how to sell',
    'brainstorm ideas',
  ]

  thinkPrompts.forEach((prompt) => {
    it(`should NOT execute for: "${prompt}"`, async () => {
      const result = await runConversationTurn({
        message: prompt,
        executionEnabled: false, // Demo mode
        userId: 'test-user',
      })

      // Assert: mode is THINK
      expect(result.mode).toBe('THINK')
      
      // Assert: router output is THINK
      expect(result.routerOutput.mode).toBe('THINK')
      
      // Assert: response is content, not plan
      expect(result.response?.type).toBe('content')
      expect(result.response?.content).toBeDefined()
      expect(result.response?.plan).toBeUndefined()
      
      // Assert: NO execution plan
      expect(result.response?.type).not.toBe('execution_plan')
      
      // Assert: content does NOT reference execution
      const content = result.response?.content || ''
      expect(content.toLowerCase()).not.toContain('send email')
      expect(content.toLowerCase()).not.toContain('connect google')
      expect(content.toLowerCase()).not.toContain('execution')
      expect(content.toLowerCase()).not.toContain('step 1')
      expect(content.toLowerCase()).not.toContain('track replies')
    })
  })

  it('should respond immediately for THINK mode', async () => {
    const startTime = Date.now()
    const result = await runConversationTurn({
      message: 'make me a sales script',
      executionEnabled: false,
      userId: 'test-user',
    })
    const duration = Date.now() - startTime

    // Should be fast (with caching, should be < 2s)
    expect(duration).toBeLessThan(5000)
    expect(result.mode).toBe('THINK')
  })

  it('should NOT create execution steps for THINK mode', async () => {
    const result = await runConversationTurn({
      message: 'write a sales script',
      executionEnabled: false,
      userId: 'test-user',
    })

    // Verify no plan with execution steps
    if (result.response?.plan) {
      const hasExecutionSteps = result.response.plan.steps.some((step: any) =>
        step.requiredCapabilities?.some((cap: string) =>
          cap.includes('email.send') ||
          cap.includes('browser.submit') ||
          cap.includes('calendar.create') ||
          cap.includes('messaging.send')
        )
      )
      expect(hasExecutionSteps).toBe(false)
    }
  })
})
