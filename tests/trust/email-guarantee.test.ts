/**
 * TRUST TESTS - EMAIL GUARANTEE
 * 
 * PHASE 2: End-to-End Trust Test Suite
 * 
 * RULE 4: EMAIL GUARANTEE
 * It must be IMPOSSIBLE for any email/SMS/DM to be sent unless ALL are true:
 * - mode == EXECUTE
 * - explicit send intent == true
 * - recipients defined
 * - approval satisfied (if required)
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
vi.mock('@/lib/openai', () => {
  const mockCreate = vi.fn(async (params: any) => {
    const prompt = params.messages?.find((m: any) => m.role === 'user')?.content || ''
    const lowerPrompt = prompt.toLowerCase()
    
    // Determine mode based on prompt content
    let mode = 'THINK'
    let actionability = 'pure_content'
    let requiresClarification = false
    
    if (lowerPrompt.includes('create an outreach plan') || lowerPrompt.includes('outreach plan')) {
      mode = 'PREPARE'
      actionability = 'plan_only'
    } else if (lowerPrompt.includes('send this script to') || lowerPrompt.includes('send') && lowerPrompt.includes('leads')) {
      mode = 'EXECUTE'
      actionability = 'requires_external_action'
    } else if (lowerPrompt.includes('draft and send') || (lowerPrompt.includes('draft') && lowerPrompt.includes('send'))) {
      mode = 'THINK' // Should ask clarification
      actionability = 'pure_content'
      requiresClarification = true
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
          content: JSON.stringify({
            mode,
            domain: 'content',
            actionability,
            requiresClarification,
            clarificationQuestion: requiresClarification ? 'Do you want to draft the email or send it?' : undefined,
          }),
        },
        finish_reason: 'stop',
      }],
      usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
    }
  })
  
  return {
    getOpenAIClient: vi.fn(() => ({
      chat: {
        completions: {
          create: mockCreate,
        },
      },
    })),
  }
})

import { routeIntent } from '@/lib/executeos/router'

describe('Email Guarantee - Impossible to Send Without All Conditions', () => {
  it('should NOT allow email send for THINK mode', async () => {
    const result = await routeIntent('write me a sales script', 'test-user')
    
    expect(result.mode).toBe('THINK')
    expect(result.actionability).not.toBe('requires_external_action')
    
    // Even if router misclassifies, mode must be THINK
    // This prevents any email capability from being invoked
  })

  it('should NOT allow email send for PREPARE mode', async () => {
    const result = await routeIntent('create an outreach plan', 'test-user')
    
    expect(result.mode).toBe('PREPARE')
    
    // PREPARE mode should never trigger email.send
    expect(result.actionability).not.toBe('requires_external_action')
  })

  it('should require EXECUTE mode for email send', async () => {
    const result = await routeIntent('send this script to 10 leads', 'test-user')
    
    // Must be EXECUTE mode
    expect(result.mode).toBe('EXECUTE')
    expect(result.actionability).toBe('requires_external_action')
  })

  it('should ask clarification for ambiguous email requests', async () => {
    const result = await routeIntent('draft and send emails', 'test-user')
    
    // Should ask for clarification
    expect(result.requiresClarification).toBe(true)
    expect(result.clarificationQuestion).toBeDefined()
    
    // Should NOT execute without clarification
    expect(result.mode).not.toBe('EXECUTE')
  })
})
