/**
 * TRUST TESTS - PREPARE MODE
 * 
 * PHASE 2: End-to-End Trust Test Suite
 * 
 * RULE 2: PREPARE MODE
 * - Requests like: plan, outline, strategy, checklist
 * - Must:
 *   - Respond in chat with plan/assets
 *   - NEVER execute
 *   - NEVER send messages
 *   - NEVER open execution drawer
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
      upsert: vi.fn(() => chain),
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
              content: JSON.stringify({ mode: 'PREPARE', domain: 'sales' }),
            },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
        })),
      },
    },
  })),
}))

// Mock router
vi.mock('@/lib/executeos/router', () => ({
  routeIntent: vi.fn(async (message: string) => ({
    mode: 'PREPARE',
    domain: 'sales',
    actionability: 'plan_only',
    confidence: { mode: 0.95, domain: 0.9, actionability: 0.95 },
    reasoning: { mode: 'Planning request', domain: 'Sales', actionability: 'Plan only' },
    requiresClarification: false,
  })),
}))

import { runConversationTurn } from '@/lib/executeos/conversation-handler'

describe('PREPARE Mode - Planning Only, No Execution', () => {
  const preparePrompts = [
    'create an outreach plan',
    'make a content strategy',
    'outline a campaign',
    'give me a checklist',
  ]

  preparePrompts.forEach((prompt) => {
    it(`should NOT execute for: "${prompt}"`, async () => {
      const result = await runConversationTurn({
        message: prompt,
        executionEnabled: false,
        userId: 'test-user',
      })

      // Assert: mode is PREPARE
      expect(result.mode).toBe('PREPARE')
      
      // Assert: response is plan, not execution
      expect(result.response?.type).toBe('plan')
      expect(result.response?.plan).toBeDefined()
      
      // Assert: plan has NO execution steps
      if (result.response?.plan) {
        const plan = result.response.plan
        const hasExecutionSteps = plan.steps.some((step: any) =>
          step.requiredCapabilities?.some((cap: string) =>
            cap.includes('email.send') ||
            cap.includes('browser.submit') ||
            cap.includes('calendar.create') ||
            cap.includes('messaging.send') ||
            cap.includes('sms.send')
          )
        )
        expect(hasExecutionSteps).toBe(false)
      }
    })
  })
})
