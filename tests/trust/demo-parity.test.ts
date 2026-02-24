/**
 * TRUST TESTS - DEMO PARITY
 * 
 * PHASE 4: Demo = ChatGPT First (Forever)
 * 
 * Demo MUST:
 * - Use the same router/clarifier/conversation handler as production
 * - Behave like ChatGPT for THINK/PREPARE
 * - NOT show execution UI unless EXECUTE intent
 * - NOT push "Connect Google" unless EXECUTE intent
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
              content: 'Here is your sales script...',
            },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
        })),
      },
    },
  })),
}))

import { runConversationTurn } from '@/lib/executeos/conversation-handler'

describe('Demo Parity - ChatGPT Behavior for THINK/PREPARE', () => {
  it('should behave like ChatGPT for "make me a sales script"', async () => {
    const result = await runConversationTurn({
      message: 'make me a sales script',
      executionEnabled: false, // Demo mode
      userId: undefined,
    })

    // Assert: THINK mode
    expect(result.mode).toBe('THINK')
    
    // Assert: Content response, not plan
    expect(result.response?.type).toBe('content')
    expect(result.response?.content).toBeDefined()
    expect(result.response?.plan).toBeUndefined()
    
    // Assert: No execution artifacts
    const content = result.response?.content || ''
    expect(content.toLowerCase()).not.toContain('connect google')
    expect(content.toLowerCase()).not.toContain('execution')
    expect(content.toLowerCase()).not.toContain('step 1')
    expect(content.toLowerCase()).not.toContain('send emails')
    expect(content.toLowerCase()).not.toContain('track replies')
  })

  it('should use same router as production', async () => {
    // Demo and production should route identically
    const demoResult = await runConversationTurn({
      message: 'write a pitch',
      executionEnabled: false,
      userId: undefined,
    })

    const prodResult = await runConversationTurn({
      message: 'write a pitch',
      executionEnabled: true,
      userId: 'test-user',
    })

    // Router output should be identical (mode, domain, actionability)
    expect(demoResult.routerOutput.mode).toBe(prodResult.routerOutput.mode)
    expect(demoResult.routerOutput.domain).toBe(prodResult.routerOutput.domain)
    expect(demoResult.routerOutput.actionability).toBe(prodResult.routerOutput.actionability)
  })

  it('should NOT show execution UI for THINK mode', async () => {
    const result = await runConversationTurn({
      message: 'make me a sales script',
      executionEnabled: false,
      userId: undefined,
    })

    // Response should be content only, no execution plan
    expect(result.response?.type).toBe('content')
    expect(result.response?.type).not.toBe('execution_plan')
  })

  it('should show execution UI ONLY for EXECUTE mode', async () => {
    const result = await runConversationTurn({
      message: 'send this script to 10 leads',
      executionEnabled: false, // Demo - will simulate
      userId: undefined,
    })

    // Should be EXECUTE mode
    expect(result.mode).toBe('EXECUTE')
    
    // Should have execution plan (simulated in demo)
    expect(result.response?.type).toBe('execution_plan')
    expect(result.response?.plan).toBeDefined()
  })
})
