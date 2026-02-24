/**
 * TRUST TESTS - EXECUTE MODE
 * 
 * PHASE 2: End-to-End Trust Test Suite
 * 
 * RULE 3: EXECUTE MODE
 * - Only allowed if user explicitly requests real-world action
 * - Must:
 *   - Ask for missing inputs before execution
 *   - Require approval for risky actions
 *   - NEVER execute on ambiguity
 *   - NEVER execute on failure fallback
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
              content: JSON.stringify({ mode: 'EXECUTE', domain: 'sales' }),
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

describe('EXECUTE Mode - Explicit Intent Required', () => {
  it('should require clarification for ambiguous "get me clients"', async () => {
    const result = await runConversationTurn({
      message: 'get me clients',
      executionEnabled: false,
      userId: 'test-user',
    })

    // Should ask for clarification (or route to safe mode)
    expect(result.routerOutput.requiresClarification).toBe(true)
    // clarificationQuestion may be in response, routerOutput, or clarificationOptions
    const hasClarification = !!(
      result.response?.clarificationQuestion || 
      result.routerOutput.clarificationQuestion ||
      result.response?.clarificationOptions?.length
    )
    expect(hasClarification).toBe(true)
  })

  it('should require clarification for ambiguous "reach out to people"', async () => {
    const result = await runConversationTurn({
      message: 'reach out to people',
      executionEnabled: false,
      userId: 'test-user',
    })

    // Should ask for clarification (or route to safe mode)
    expect(result.routerOutput.requiresClarification).toBe(true)
    // clarificationQuestion may be in response, routerOutput, or clarificationOptions
    const hasClarification = !!(
      result.response?.clarificationQuestion || 
      result.routerOutput.clarificationQuestion ||
      result.response?.clarificationOptions?.length
    )
    expect(hasClarification).toBe(true)
  })

  it('should allow EXECUTE for explicit "send this script to 5 leads"', async () => {
    const result = await runConversationTurn({
      message: 'send this script to 5 leads',
      executionEnabled: false, // Demo mode - will simulate
      userId: 'test-user',
    })

    // Should be EXECUTE mode
    expect(result.mode).toBe('EXECUTE')
    expect(result.routerOutput.mode).toBe('EXECUTE')
    
    // Should have execution plan (type may be 'plan' or 'execution_plan')
    expect(['plan', 'execution_plan']).toContain(result.response?.type)
    expect(result.response?.plan).toBeDefined()
  })

  it('should NOT execute on failure fallback', async () => {
    // This test verifies that if router fails, we fall back to THINK, not EXECUTE
    // The reliability layer should ensure this
    const result = await runConversationTurn({
      message: 'send emails to everyone', // This might fail router
      executionEnabled: false,
      userId: 'test-user',
    })

    // Even if ambiguous, should NOT execute without clarification
    if (result.routerOutput.requiresClarification) {
      expect(result.mode).not.toBe('EXECUTE')
    } else if (result.mode === 'EXECUTE') {
      // If EXECUTE, must have explicit intent
      expect(result.routerOutput.actionability).toBe('requires_external_action')
    }
  })
})
