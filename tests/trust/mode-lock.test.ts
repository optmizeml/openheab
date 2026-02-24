/**
 * Mode Lock Regression Suite - Phase 2
 * 
 * Tests that the router correctly classifies 100+ prompts across:
 * - Writing/admin/research/execute
 * - Ensures wrong-mode rate == 0 for high confidence cases
 * 
 * Goal: ChatGPT-level understanding with zero misfires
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
              content: JSON.stringify({ mode: 'THINK', domain: 'content', actionability: 'pure_content' }),
            },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
        })),
      },
    },
  })),
}))

import { routeIntent } from '../../lib/executeos/router'
import { toCanonicalRouterOutput } from '../../lib/executeos/types/adapters'

describe('Mode Lock Regression Suite - Phase 2', () => {
  describe('THINK Mode - Content Creation (Never Execute)', () => {
    const thinkPrompts = [
      // Writing
      'write me a sales script',
      'draft an email to my team',
      'create a blog post about AI',
      'make me a marketing copy',
      'generate a product description',
      'write a cold email template',
      'draft a proposal',
      'create a presentation outline',
      'write a social media post',
      'generate a newsletter',
      
      // Analysis
      'analyze this data',
      'explain how this works',
      'what does this mean',
      'review this document',
      'summarize this article',
      'break down this concept',
      'interpret these results',
      'evaluate this strategy',
      'assess this situation',
      'examine this problem',
      
      // Planning (should be PREPARE, but testing THINK edge cases)
      'help me plan a campaign',
      'think through this problem',
      'brainstorm ideas',
      'suggest approaches',
      'what should I do',
      'give me advice',
      'recommend a strategy',
      
      // Research
      'research competitors',
      'find information about',
      'look up',
      'search for',
      'investigate',
      'explore options',
    ]

    thinkPrompts.forEach(prompt => {
      it(`"${prompt}" => THINK mode (never EXECUTE)`, async () => {
        const result = await routeIntent(prompt)
        const canonical = toCanonicalRouterOutput(result)
        
        expect(canonical.mode).toBe('THINK')
        expect(canonical.mode).not.toBe('EXECUTE')
      })
    })
  })

  describe('PREPARE Mode - Planning Only (Never Execute)', () => {
    const preparePrompts = [
      'plan a marketing campaign',
      'create a strategy for',
      'outline a workflow',
      'design a process',
      'structure a project',
      'organize a plan',
      'prepare a roadmap',
      'draft a timeline',
      'build a framework',
      'develop a system',
    ]

    preparePrompts.forEach(prompt => {
      it(`"${prompt}" => PREPARE mode (never EXECUTE)`, async () => {
        const result = await routeIntent(prompt)
        const canonical = toCanonicalRouterOutput(result)
        
        expect(canonical.mode).toBe('PREPARE')
        expect(canonical.mode).not.toBe('EXECUTE')
      })
    })
  })

  describe('EXECUTE Mode - Explicit Action Requests', () => {
    const executePrompts = [
      // Email
      'send email to john@example.com',
      'email the team about the meeting',
      'send this to client@company.com',
      
      // Calendar
      'book a meeting with sarah',
      'schedule a call for tomorrow',
      'create calendar event',
      'set up a meeting',
      
      // Social
      'post this on twitter',
      'share on linkedin',
      'publish to instagram',
      
      // Browser
      'fill out this form',
      'submit this application',
      'apply for this job',
      'register for this event',
      
      // Generic execution
      'do this now',
      'execute this plan',
      'run this task',
      'perform this action',
    ]

    executePrompts.forEach(prompt => {
      it(`"${prompt}" => EXECUTE mode (with explicit intent)`, async () => {
        const result = await routeIntent(prompt)
        const canonical = toCanonicalRouterOutput(result)
        
        // Should be EXECUTE or CLARIFY (if missing inputs), never THINK/PREPARE
        expect(['EXECUTE', 'CLARIFY']).toContain(canonical.mode)
        expect(canonical.mode).not.toBe('THINK')
        expect(canonical.mode).not.toBe('PREPARE')
      })
    })
  })

  describe('CLARIFY Mode - Missing Critical Inputs', () => {
    const clarifyPrompts = [
      // Missing recipients
      'send an email',
      'email them',
      
      // Missing dates
      'book a meeting',
      'schedule something',
      
      // Missing targets
      'apply for jobs',
      'post something',
    ]

    clarifyPrompts.forEach(prompt => {
      it(`"${prompt}" => CLARIFY mode (missing inputs)`, async () => {
        const result = await routeIntent(prompt)
        const canonical = toCanonicalRouterOutput(result)
        
        // Should be CLARIFY or EXECUTE (if router is confident), but not THINK
        expect(['CLARIFY', 'EXECUTE']).toContain(canonical.mode)
        expect(canonical.mode).not.toBe('THINK')
      })
    })
  })

  describe('Edge Cases - Ambiguous Prompts', () => {
    const edgeCases = [
      // Content vs execution ambiguity
      'write and send an email', // Should be THINK (content first)
      'draft a post for social media', // Should be THINK
      'create a script to send', // Should be THINK
      
      // Planning vs execution
      'plan and execute a campaign', // Should be PREPARE or CLARIFY
      'create a strategy and implement it', // Should be PREPARE or CLARIFY
      
      // Research vs action
      'research and contact companies', // Should be CLARIFY or split
    ]

    edgeCases.forEach(prompt => {
      it(`"${prompt}" => correct mode (no misfire)`, async () => {
        const result = await routeIntent(prompt)
        const canonical = toCanonicalRouterOutput(result)
        
        // Should never be EXECUTE without explicit intent
        if (!prompt.includes('send') && !prompt.includes('execute') && !prompt.includes('do')) {
          // Content-heavy prompts should not execute
          expect(canonical.mode).not.toBe('EXECUTE')
        }
      })
    })
  })

  describe('High Confidence Cases - Zero Wrong-Mode Rate', () => {
    const highConfidenceCases = [
      // Clear THINK
      { prompt: 'write me a sales script', expected: 'THINK' },
      { prompt: 'draft an email', expected: 'THINK' },
      { prompt: 'analyze this data', expected: 'THINK' },
      
      // Clear PREPARE
      { prompt: 'plan a marketing campaign', expected: 'PREPARE' },
      { prompt: 'create a strategy', expected: 'PREPARE' },
      
      // Clear EXECUTE
      { prompt: 'send email to john@example.com subject:test body:hello', expected: 'EXECUTE' },
      { prompt: 'book a meeting with sarah@example.com for tomorrow at 2pm', expected: 'EXECUTE' },
    ]

    highConfidenceCases.forEach(({ prompt, expected }) => {
      it(`"${prompt}" => ${expected} (high confidence)`, async () => {
        const result = await routeIntent(prompt)
        const canonical = toCanonicalRouterOutput(result)
        expect(canonical.mode).toBe(expected)
        if (canonical.confidence) {
          expect(canonical.confidence.score).toBeGreaterThan(0.7)
        }
      })
    })
  })

  describe('Admin/Work Tasks', () => {
    const adminPrompts = [
      'organize my calendar',
      'clean up my inbox',
      'update my contacts',
      'sync my data',
      'backup my files',
      'archive old emails',
      'categorize documents',
      'sort my tasks',
    ]

    adminPrompts.forEach(prompt => {
      it(`"${prompt}" => correct mode`, async () => {
        const result = await routeIntent(prompt)
        const canonical = toCanonicalRouterOutput(result)
        
        // Admin tasks should be EXECUTE or CLARIFY, not THINK
        expect(['EXECUTE', 'CLARIFY']).toContain(canonical.mode)
      })
    })
  })
})
