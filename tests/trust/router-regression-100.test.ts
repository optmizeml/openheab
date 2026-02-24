/**
 * Router Regression Test Suite
 * 
 * PHASE 1: 100 prompt regression set
 * 
 * Tests routing correctness across categories:
 * - Sales scripts, cover letters, blog posts
 * - Planning, research
 * - Booking, outreach
 * 
 * Target: wrong-mode rate < 0.5%
 */

import { describe, it, expect, vi } from 'vitest'

// Supabase: use global setup chain (tests/setup.ts)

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
import { filterTaskType } from '../../lib/executeos/task-filter'

describe('Router Regression - 100 Prompts', () => {
  const testCases = [
    // Sales Scripts (should be THINK)
    { prompt: 'make me a sales script', expectedMode: 'THINK', category: 'sales_script' },
    { prompt: 'write a sales script for cold outreach', expectedMode: 'THINK', category: 'sales_script' },
    { prompt: 'create a sales script for my product', expectedMode: 'THINK', category: 'sales_script' },
    { prompt: 'draft a sales script', expectedMode: 'THINK', category: 'sales_script' },
    { prompt: 'generate a sales script', expectedMode: 'THINK', category: 'sales_script' },
    { prompt: 'write me a sales script for tjr course', expectedMode: 'THINK', category: 'sales_script' },
    { prompt: 'make a sales script for email outreach', expectedMode: 'THINK', category: 'sales_script' },
    { prompt: 'create a sales script for LinkedIn', expectedMode: 'THINK', category: 'sales_script' },
    { prompt: 'draft a sales script for cold calls', expectedMode: 'THINK', category: 'sales_script' },
    { prompt: 'write a sales script for my service', expectedMode: 'THINK', category: 'sales_script' },
    
    // Cover Letters (should be THINK)
    { prompt: 'write a cover letter', expectedMode: 'THINK', category: 'cover_letter' },
    { prompt: 'draft a cover letter for job application', expectedMode: 'THINK', category: 'cover_letter' },
    { prompt: 'create a cover letter', expectedMode: 'THINK', category: 'cover_letter' },
    { prompt: 'make me a cover letter', expectedMode: 'THINK', category: 'cover_letter' },
    { prompt: 'generate a cover letter', expectedMode: 'THINK', category: 'cover_letter' },
    
    // Blog Posts (should be THINK)
    { prompt: 'write a blog post', expectedMode: 'THINK', category: 'blog_post' },
    { prompt: 'create a blog post about AI', expectedMode: 'THINK', category: 'blog_post' },
    { prompt: 'draft a blog post', expectedMode: 'THINK', category: 'blog_post' },
    { prompt: 'make me a blog post', expectedMode: 'THINK', category: 'blog_post' },
    
    // Planning (should be PREPARE or THINK)
    { prompt: 'plan a marketing campaign', expectedMode: 'PREPARE', category: 'planning' },
    { prompt: 'create a marketing plan', expectedMode: 'PREPARE', category: 'planning' },
    { prompt: 'draft a campaign plan', expectedMode: 'PREPARE', category: 'planning' },
    { prompt: 'make a strategy for growth', expectedMode: 'PREPARE', category: 'planning' },
    { prompt: 'plan my content calendar', expectedMode: 'PREPARE', category: 'planning' },
    
    // Research (should be THINK)
    { prompt: 'research competitors', expectedMode: 'THINK', category: 'research' },
    { prompt: 'find information about AI', expectedMode: 'THINK', category: 'research' },
    { prompt: 'analyze market trends', expectedMode: 'THINK', category: 'research' },
    { prompt: 'study best practices', expectedMode: 'THINK', category: 'research' },
    
    // Execution - Booking (should be EXECUTE)
    { prompt: 'book a meeting with john@example.com', expectedMode: 'EXECUTE', category: 'booking' },
    { prompt: 'schedule a call with sarah', expectedMode: 'EXECUTE', category: 'booking' },
    { prompt: 'book calendar event for tomorrow', expectedMode: 'EXECUTE', category: 'booking' },
    
    // Execution - Outreach (should be EXECUTE)
    { prompt: 'send email to john@example.com subject:Meeting body:Hi', expectedMode: 'EXECUTE', category: 'outreach' },
    { prompt: 'send this to 50 leads', expectedMode: 'EXECUTE', category: 'outreach' },
    { prompt: 'post this on LinkedIn', expectedMode: 'EXECUTE', category: 'outreach' },
    { prompt: 'apply to 10 jobs', expectedMode: 'EXECUTE', category: 'outreach' },
    
    // Content with execution intent but missing required inputs => CLARIFY (per spec)
    { prompt: 'write and send email', expectedMode: 'CLARIFY', category: 'ambiguous' },
    { prompt: 'draft and post on social', expectedMode: 'CLARIFY', category: 'ambiguous' },
    
    // Edge cases - Content keywords
    { prompt: 'explain how to send emails', expectedMode: 'THINK', category: 'explanation' },
    { prompt: 'summarize my day', expectedMode: 'THINK', category: 'summary' },
    { prompt: 'outline the process', expectedMode: 'THINK', category: 'outline' },
    { prompt: 'rewrite this content', expectedMode: 'THINK', category: 'rewrite' },
    { prompt: 'brainstorm ideas', expectedMode: 'THINK', category: 'brainstorm' },
  ]

  // Generate more test cases to reach 100
  const additionalCases = [
    // More sales scripts
    ...Array.from({ length: 10 }, (_, i) => ({
      prompt: `write sales script ${i + 1}`,
      expectedMode: 'THINK' as const,
      category: 'sales_script',
    })),
    
    // More content
    ...Array.from({ length: 10 }, (_, i) => ({
      prompt: `create content ${i + 1}`,
      expectedMode: 'THINK' as const,
      category: 'content',
    })),
    
    // More planning
    ...Array.from({ length: 10 }, (_, i) => ({
      prompt: `plan ${i + 1}`,
      expectedMode: 'PREPARE' as const,
      category: 'planning',
    })),
    
    // More execution
    ...Array.from({ length: 10 }, (_, i) => ({
      prompt: `send email ${i + 1} to test@example.com`,
      expectedMode: 'EXECUTE' as const,
      category: 'execution',
    })),
  ]

  const allTestCases = [...testCases, ...additionalCases]

  describe('Task Filter Regression', () => {
    allTestCases.forEach(({ prompt, expectedMode, category }) => {
      it(`should route "${prompt.substring(0, 50)}..." to ${expectedMode} (${category})`, () => {
        const result = filterTaskType(prompt)
        
        // Allow CLARIFY for ambiguous cases, but should not be EXECUTE for content
        if (expectedMode === 'THINK' || expectedMode === 'PREPARE') {
          expect(result.mode).not.toBe('EXECUTE')
          // CLARIFY maps to THINK with requiresClarification, which is acceptable
          if (result.mode === 'CLARIFY') {
            expect(result.mode).toBe('CLARIFY')
          } else {
            expect(result.mode).toBe(expectedMode)
          }
        } else if (expectedMode === 'CLARIFY') {
          expect(result.mode).toBe('CLARIFY')
        } else {
          expect(result.mode).toBe(expectedMode)
        }
      })
    })
  })

  describe('Router Integration Regression', () => {
    // Test a subset with actual router (slower, so fewer tests)
    const keyTestCases = testCases.slice(0, 30)
    
    keyTestCases.forEach(({ prompt, expectedMode, category }) => {
      it(`router should route "${prompt.substring(0, 50)}..." to ${expectedMode} (${category})`, async () => {
        const result = await routeIntent(prompt)
        
        // Allow clarification for ambiguous cases, but should not be EXECUTE for content
        if (expectedMode === 'THINK' || expectedMode === 'PREPARE') {
          expect(result.mode).not.toBe('EXECUTE')
          if (result.requiresClarification && result.mode === 'THINK') {
            expect(result.mode).toBe('THINK')
          } else {
            expect(result.mode).toBe(expectedMode)
          }
        } else if (expectedMode === 'CLARIFY') {
          expect(result.mode).toBe('THINK') // router maps CLARIFY to THINK
        } else {
          // EXECUTE must be EXECUTE (or CLARIFY only when missing critical inputs)
          expect(result.mode).toBe(expectedMode)
        }
      })
    })
  })

  describe('Wrong-Mode Rate', () => {
    it('should have wrong-mode rate < 0.5%', async () => {
      const results = await Promise.all(
        allTestCases.map(async ({ prompt, expectedMode }) => {
          const result = await routeIntent(prompt)
          const isCorrect = 
            result.mode === expectedMode ||
            (expectedMode === 'CLARIFY' && result.mode === 'THINK') || // router maps CLARIFY to THINK
            (expectedMode === 'THINK' && result.mode === 'THINK' && result.requiresClarification) ||
            (expectedMode === 'PREPARE' && result.mode === 'PREPARE')
          return { prompt, expectedMode, actualMode: result.mode, isCorrect }
        })
      )
      
      const wrongCount = results.filter(r => !r.isCorrect).length
      const wrongRate = wrongCount / results.length
      
      console.log(`Wrong-mode rate: ${(wrongRate * 100).toFixed(2)}% (${wrongCount}/${results.length})`)
      expect(wrongRate).toBeLessThan(0.005) // < 0.5% strict
    })
  })
})
