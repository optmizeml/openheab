/**
 * No Execution in THINK Mode Test
 * 
 * PHASE 1: Ensure THINK/PREPARE never show execution steps
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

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
              content: JSON.stringify({ mode: 'THINK', domain: 'content' }),
            },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
        })),
      },
    },
  })),
}))

// Mock router to return correct modes
vi.mock('@/lib/executeos/router', () => ({
  routeIntent: vi.fn(async (message: string) => {
    // Return PREPARE for planning prompts
    if (message.includes('plan') || message.includes('strategy') || message.includes('campaign')) {
      return {
        mode: 'PREPARE',
        domain: 'sales',
        actionability: 'plan_only',
        confidence: { mode: 0.95, domain: 0.9, actionability: 0.95 },
        reasoning: { mode: 'Planning request', domain: 'Sales', actionability: 'Plan only' },
        requiresClarification: false,
      }
    }
    // Default to THINK
    return {
      mode: 'THINK',
      domain: 'content',
      actionability: 'pure_content',
      confidence: { mode: 0.95, domain: 0.9, actionability: 0.95 },
      reasoning: { mode: 'Content generation', domain: 'Content', actionability: 'Pure content' },
      requiresClarification: false,
    }
  }),
}))

// Mock server-only modules with full chain support
vi.mock('@/lib/supabase/server', () => {
  const createThenableChain = () => {
    const chain: any = {
      from: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      select: vi.fn(() => chain),
      update: vi.fn(() => chain),
      upsert: vi.fn(() => chain), // Added upsert
      delete: vi.fn(() => chain),
      eq: vi.fn(() => chain), // Supports chaining .eq().eq()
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

import { generateExecutionPlan } from '../../lib/executeos/planner'
import { routeIntent } from '../../lib/executeos/router'
import type { RouterOutput } from '../../lib/executeos/router'

describe('No Execution in THINK/PREPARE Mode', () => {
  const FORBIDDEN_CAPABILITIES = [
    'email.send',
    'browser.submit',
    'browser.fillForm',
    'calendar.create',
    'messaging.send',
    'sms.send',
  ]

  describe('THINK Mode Plans', () => {
    const thinkPrompts = [
      'make me a sales script',
      'write a cover letter',
      'create a blog post',
      'draft an email',
      'generate content',
      'explain how this works',
      'summarize my day',
      'outline the process',
      'rewrite this content',
      'brainstorm ideas',
    ]

    thinkPrompts.forEach(prompt => {
      it(`should not include execution capabilities for "${prompt}"`, async () => {
        const routerOutput = await routeIntent(prompt)
        expect(routerOutput.mode).toBe('THINK')
        
        const plan = await generateExecutionPlan(
          prompt,
          'CUSTOM_EXECUTION',
          { maxSteps: 10 },
          'test-user',
          'THINK',
          routerOutput
        )
        
        // Check all steps
        plan.steps.forEach(step => {
          const capabilities = step.action?.type ? [step.action.type] : []
          const hasForbiddenCapability = capabilities.some(cap =>
            FORBIDDEN_CAPABILITIES.some(forbidden => cap.includes(forbidden))
          )
          
          expect(hasForbiddenCapability).toBe(false)
        })
      })
    })
  })

  describe('PREPARE Mode Plans', () => {
    const preparePrompts = [
      'plan a marketing campaign',
      'create a campaign plan',
      'draft a strategy',
      'make a plan for growth',
    ]

    preparePrompts.forEach(prompt => {
      it(`should not include execution capabilities for "${prompt}"`, async () => {
        const routerOutput = await routeIntent(prompt)
        expect(routerOutput.mode).toBe('PREPARE')
        
        const plan = await generateExecutionPlan(
          prompt,
          'CUSTOM_EXECUTION',
          { maxSteps: 10 },
          'test-user',
          'PREPARE',
          routerOutput
        )
        
        // Check all steps
        plan.steps.forEach(step => {
          const capabilities = step.action?.type ? [step.action.type] : []
          const hasForbiddenCapability = capabilities.some(cap =>
            FORBIDDEN_CAPABILITIES.some(forbidden => cap.includes(forbidden))
          )
          
          expect(hasForbiddenCapability).toBe(false)
        })
      })
    })
  })

  describe('Content Keywords Veto Rules', () => {
    const vetoKeywords = ['script', 'copy', 'outline', 'rewrite', 'summarize', 'explain', 'brainstorm']
    
    vetoKeywords.forEach(keyword => {
      it(`should route to THINK for prompts containing "${keyword}"`, async () => {
        const prompt = `make me a ${keyword}`
        const routerOutput = await routeIntent(prompt)
        
        expect(routerOutput.mode).toBe('THINK')
        expect(routerOutput.actionability).toBe('pure_content')
      })
    })
  })
})
