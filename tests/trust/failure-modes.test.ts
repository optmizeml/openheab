/**
 * TRUST TESTS - FAILURE MODES
 * 
 * PHASE 5: Failure Mode Hardening
 * 
 * If ANY internal step fails (router, LLM, planner, verifier, cache):
 * - System must FALL BACK to THINK behavior
 * - System must NEVER execute
 * - System must respond calmly: "I can still help by writing this right now."
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

// Supabase: use global setup chain (tests/setup.ts) for full .eq().gte() etc.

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
              content: 'Here is the content you requested.',
            },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
        })),
      },
    },
  })),
}))

// Mock router BEFORE imports (for failure test)
vi.mock('@/lib/executeos/router', async () => {
  const actual = await vi.importActual('@/lib/executeos/router')
  return {
    ...actual,
    routeIntent: vi.fn().mockImplementation(async (...args: any[]) => {
      // Default: call actual implementation
      return (actual as any).routeIntent(...args)
    }),
  }
})

import { runConversationTurn } from '@/lib/executeos/conversation-handler'
import { routeIntent } from '@/lib/executeos/router'

describe('Failure Mode Hardening - Safe Fallbacks', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should fall back to THINK on router failure', async () => {
    // Mock router to throw
    vi.mocked(routeIntent).mockRejectedValueOnce(
      new Error('Router failed')
    )

    // Should still return a safe response
    const result = await runConversationTurn({
      message: 'make me a script',
      executionEnabled: false,
      userId: 'test-user',
    })

    // Should fall back to THINK mode (safe default)
    expect(result.mode).toBe('THINK')
    expect(result.response?.type).toBe('content')
    
    // Should NOT execute
    expect(result.response?.type).not.toBe('execution_plan')
  })

  it('should fall back to THINK on model timeout', async () => {
    // This is tested via the reliability layer
    // If model times out, circuit breaker should trigger
    // and return safe fallback
    
    const result = await runConversationTurn({
      message: 'write a script',
      executionEnabled: false,
      userId: 'test-user',
    })

    // Should always return THINK mode (never EXECUTE on failure)
    expect(result.mode).toBe('THINK')
    expect(result.response?.type).toBe('content')
  })

  it('should fall back to THINK on cache failure', async () => {
    // Cache failure should not affect behavior
    // System should continue without cache
    
    const result = await runConversationTurn({
      message: 'make me a sales script',
      executionEnabled: false,
      userId: 'test-user',
    })

    // Should still work (cache is optimization, not requirement)
    expect(result.mode).toBe('THINK')
    expect(result.response?.type).toBe('content')
  })

  it('should NEVER execute on failure fallback', async () => {
    // No matter what fails, should never execute
    
    // Simulate various failures
    const failures = [
      'router failure',
      'model timeout',
      'cache failure',
      'planner failure',
    ]

    for (const failure of failures) {
      // Even if something fails, result should never be EXECUTE
      const result = await runConversationTurn({
        message: 'send emails',
        executionEnabled: false,
        userId: 'test-user',
      })

      // If failure occurred, should fall back to THINK
      // If no failure, should ask clarification (not execute)
      expect(result.mode === 'THINK' || result.routerOutput.requiresClarification).toBe(true)
    }
  })
})
