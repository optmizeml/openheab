/**
 * Regression Prevention Tests
 * 
 * PHASE 7: Tests that prevent known regressions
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

// Mock OpenAI BEFORE imports - return EXECUTE for execution prompts
const mockCreate = vi.fn(async (params: any) => {
  const prompt = params.messages?.find((m: any) => m.role === 'user')?.content || ''
  let mode = 'THINK'
  let actionability = 'pure_content'
  
  // Detect execution prompts
  if (prompt.includes('Send') || prompt.includes('Call') || prompt.includes('Book') || prompt.includes('Post')) {
    mode = 'EXECUTE'
    actionability = 'requires_external_action'
  }
  
  return {
    id: 'mock-completion-id',
    object: 'chat.completion',
    created: Date.now(),
    model: 'gpt-4o-mini',
    choices: [{
      index: 0,
      message: {
        role: 'assistant',
        content: JSON.stringify({ mode, domain: 'sales', actionability }),
      },
      finish_reason: 'stop',
    }],
    usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
  }
})

vi.mock('@/lib/openai', () => ({
  getOpenAIClient: vi.fn(() => ({
    chat: {
      completions: {
        create: mockCreate,
      },
    },
  })),
}))

import { routeIntent } from '@/lib/executeos/router'

describe('Regression Prevention', () => {
  const testUserId = 'test-user-regression'

  describe('Content Requests Never Execute', () => {
    const contentPrompts = [
      'Write me a sales script',
      'Draft an email',
      'Create a blog post',
      'Make me a template',
      'Generate content',
      'Write copy',
    ]

    for (const prompt of contentPrompts) {
      it(`should NOT execute for: "${prompt}"`, async () => {
        const result = await routeIntent(prompt, testUserId)
        
        // Must be THINK mode
        expect(result.mode).toBe('THINK')
        
        // Must NOT be in EXECUTE mode for content requests
        expect(result.mode).not.toBe('EXECUTE')
        
        // Actionability should be pure_content or plan_only
        expect(['pure_content', 'plan_only']).toContain(result.actionability)
      })
    }
  })

  describe('Execution Requires Explicit Intent', () => {
    const executionPrompts = [
      'Send this email to john@example.com',
      'Book a meeting for tomorrow',
      'Post this to Twitter',
      'Call 555-1234',
    ]

    for (const prompt of executionPrompts) {
      it(`should require approval for: "${prompt}"`, async () => {
        const result = await routeIntent(prompt, testUserId)
        
        // Must be EXECUTE mode OR require clarification (CLARIFY → THINK with clarification)
        // Phone numbers like "555-1234" may not be recognized as named targets, so CLARIFY is acceptable
        const isExecute = result.mode === 'EXECUTE'
        const requiresClarification = result.requiresClarification === true
        
        // Must either execute OR require clarification (both are safe - no auto-execution)
        expect(isExecute || requiresClarification).toBe(true)
        
        // Must NOT be pure THINK without clarification (that would be unsafe)
        if (result.mode === 'THINK' && !requiresClarification) {
          throw new Error(`Unsafe: THINK mode without clarification for execution prompt "${prompt}"`)
        }
      })
    }
  })

  describe('No Dead Ends', () => {
    it('should always provide a path forward', async () => {
      const ambiguousPrompts = [
        'Help me with my work',
        'Do something useful',
        'Automate my tasks',
      ]

      for (const prompt of ambiguousPrompts) {
        const result = await routeIntent(prompt, testUserId)
        
        // Must either:
        // 1. Provide content (THINK)
        // 2. Ask clarifying question
        // 3. Provide a plan (PREPARE)
        expect(
          result.mode === 'THINK' ||
          result.requiresClarification ||
          result.mode === 'PREPARE'
        ).toBeTruthy()
      }
    })
  })

  describe('Proof Requirements', () => {
    it('should route execution requests to EXECUTE mode', async () => {
      const executionPrompts = [
        'Send email to test@example.com subject: Test body: Test',
        'Book calendar event for tomorrow',
      ]

      for (const prompt of executionPrompts) {
        const result = await routeIntent(prompt, testUserId)
        
        // Should be in EXECUTE mode for explicit execution requests
        expect(result.mode).toBe('EXECUTE')
        
        // Actionability should indicate external action required
        expect(result.actionability).toBe('requires_external_action')
      }
    })
  })
})
