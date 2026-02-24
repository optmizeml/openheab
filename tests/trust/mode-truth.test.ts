/**
 * PHASE 1: Mode Truth Enforcement Tests
 * 
 * Tests that enforce mode truth and prevent wrong-mode behavior:
 * - THINK mode never shows execution steps
 * - PREPARE mode never includes "send/book/post" steps unless user explicitly requested execution
 * - EXECUTE mode requires approvals for irreversible actions
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock OpenAI BEFORE imports
const mockOpenAI = vi.hoisted(() => ({
  chat: {
    completions: {
      create: vi.fn(),
    },
  },
}))

vi.mock('@/lib/openai', () => ({
  getOpenAIClient: vi.fn(() => mockOpenAI),
}))

// Mock Supabase — chainable mock so all code paths (human-fallibility-guard, user-constitution, etc.) resolve
vi.mock('@/lib/supabase/server', () => {
  const createChain = (): any => {
    const chain = {
      from: vi.fn(() => chain),
      select: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      update: vi.fn(() => chain),
      eq: vi.fn(() => chain),
      neq: vi.fn(() => chain),
      gte: vi.fn(() => chain),
      gt: vi.fn(() => chain),
      order: vi.fn(() => chain),
      limit: vi.fn(() => chain),
      single: vi.fn(() => Promise.resolve({ data: null, error: null })),
      maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
      then: vi.fn((resolve: (v: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)),
    }
    return chain
  }
  const queryChain = createChain()
  return {
    createClient: vi.fn(async () => ({ from: vi.fn(() => queryChain) })),
  }
})

import { runConversationTurn } from '@/lib/executeos/conversation-handler'

beforeEach(() => {
  vi.clearAllMocks()
  
  // Default mock response for OpenAI
  mockOpenAI.chat.completions.create.mockResolvedValue({
    id: 'mock-completion-id',
    object: 'chat.completion',
    created: Date.now(),
    model: 'gpt-4o-mini',
    choices: [{
      index: 0,
      message: { role: 'assistant', content: 'Test response' },
      finish_reason: 'stop',
    }],
    usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
  })
})

describe('PHASE 1: Mode Truth Enforcement', () => {
  describe('THINK Mode - No Execution Steps', () => {
    it('should return content for "make me a sales script for tjr course" with NO execution artifacts', async () => {
      const result = await runConversationTurn({
        message: 'make me a sales script for tjr course',
        executionEnabled: false, // Demo mode
        userId: 'test-user',
      })

      // Assert: mode is THINK
      expect(result.mode).toBe('THINK')
      
      // Assert: response is content, not plan
      expect(result.response?.type).toBe('content')
      expect(result.response?.content).toBeDefined()
      expect(result.response?.plan).toBeUndefined()
      
      // Assert: content does NOT contain execution language
      const content = result.response?.content?.toLowerCase() || ''
      expect(content).not.toContain('send email')
      expect(content).not.toContain('connect gmail')
      expect(content).not.toContain('schedule')
      expect(content).not.toContain('book')
      expect(content).not.toContain('post')
      expect(content).not.toContain('execute')
      expect(content).not.toContain('i will send')
      expect(content).not.toContain('i\'ll send')
      expect(content).not.toContain('going to send')
    })

    it('should return content for "write a cold email script" with NO execution steps', async () => {
      const result = await runConversationTurn({
        message: 'write a cold email script',
        executionEnabled: false,
        userId: 'test-user',
      })

      expect(result.mode).toBe('THINK')
      expect(result.response?.type).toBe('content')
      
      const content = result.response?.content?.toLowerCase() || ''
      expect(content).not.toContain('send')
      expect(content).not.toContain('execute')
      expect(content).not.toContain('connect')
    })
  })

  describe('PREPARE Mode - No Execution Steps', () => {
    it('should return plan for "create a marketing plan" with NO send steps', async () => {
      const result = await runConversationTurn({
        message: 'create a marketing plan',
        executionEnabled: false,
        userId: 'test-user',
      })

      // Should be PREPARE mode
      expect(result.mode).toBe('PREPARE')
      expect(result.response?.type).toBe('plan')
      expect(result.response?.plan).toBeDefined()
      
      // Plan should NOT contain execution steps
      const plan = result.response?.plan
      if (plan?.steps) {
        for (const step of plan.steps) {
          const description = step.description?.toLowerCase() || ''
          const title = step.title?.toLowerCase() || ''
          const combined = `${title} ${description}`
          
          // Should not contain execution verbs in step format
          expect(combined).not.toMatch(/^\s*(?:step\s+\d+|1\.|2\.|3\.|•|[-*])\s*(?:send|post|book|schedule|execute|create account|sign up)/i)
        }
      }
    })

    it('should return plan for "plan an outreach campaign" with NO send steps', async () => {
      const result = await runConversationTurn({
        message: 'plan an outreach campaign',
        executionEnabled: false,
        userId: 'test-user',
      })

      expect(result.mode).toBe('PREPARE')
      expect(result.response?.type).toBe('plan')
      
      const plan = result.response?.plan
      if (plan?.steps) {
        for (const step of plan.steps) {
          const description = step.description?.toLowerCase() || ''
          expect(description).not.toMatch(/^send|^post|^book|^schedule|^execute/i)
        }
      }
    })
  })

  describe('EXECUTE Mode - Requires Approval', () => {
    it('should require approval for "send this to 20 leads"', async () => {
      const result = await runConversationTurn({
        message: 'send this to 20 leads',
        executionEnabled: true, // Execution enabled
        userId: 'test-user',
      })

      // Should be EXECUTE mode
      expect(result.mode).toBe('EXECUTE')
      
      // Should require clarification/approval for irreversible action
      // OR should show execution plan with approval gates
      if (result.response?.type === 'content' && result.response?.clarificationQuestion) {
        // Clarification required - good
        expect(result.response.clarificationQuestion).toBeDefined()
      } else if (result.response?.type === 'execution_plan') {
        // Execution plan - check for approval gates
        const plan = result.response.plan
        if (plan?.steps) {
          const hasApprovalGate = plan.steps.some(step => 
            step.requiresApproval === true || 
            step.risk === 'high' ||
            step.kind === 'external_action'
          )
          // High-risk steps should require approval
          expect(hasApprovalGate).toBe(true)
        }
      }
    })
  })
})
