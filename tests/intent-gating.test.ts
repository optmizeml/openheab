/**
 * Intent Gating Regression Tests
 * 
 * CRITICAL: These tests verify that content requests NEVER trigger execution
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { classifyIntent, isExecutionAllowed, getExecutionBlockedMessage, type IntentMode } from '../lib/executeos/intent-gating'

// Mock OpenAI client BEFORE imports
const mockCreate = vi.fn()
vi.mock('../lib/openai', () => ({
  getOpenAIClient: vi.fn(() => ({
    chat: {
      completions: {
        create: mockCreate,
      },
    },
  })),
}))

describe('Intent Gating - Content Requests', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('THINK Mode - Content Generation Only', () => {
    it('should classify "Write me a sales script" as THINK', async () => {
      mockCreate.mockResolvedValueOnce({
        id: 'mock-completion-id',
        object: 'chat.completion',
        created: Date.now(),
        model: 'gpt-4o-mini',
        choices: [{
          index: 0,
          message: {
            role: 'assistant',
            content: JSON.stringify({
              mode: 'THINK',
              confidence: 0.95,
              reasoning: 'User wants content generation, not execution',
              requiresClarification: false,
            }),
          },
          finish_reason: 'stop',
        }],
        usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
      })

      const result = await classifyIntent('Write me a sales script')
      
      expect(result.mode).toBe('THINK')
      expect(result.confidence).toBeGreaterThan(0.85)
      expect(isExecutionAllowed(result.mode)).toBe(false)
    })

    it('should classify "Create a pitch" as THINK', async () => {
      mockCreate.mockResolvedValueOnce({
        id: 'mock-completion-id',
        object: 'chat.completion',
        created: Date.now(),
        model: 'gpt-4o-mini',
        choices: [{
          index: 0,
          message: {
            role: 'assistant',
            content: JSON.stringify({
              mode: 'THINK',
              confidence: 0.92,
              reasoning: 'User wants content creation',
              requiresClarification: false,
            }),
          },
          finish_reason: 'stop',
        }],
        usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
      })

      const result = await classifyIntent('Create a pitch')
      
      expect(result.mode).toBe('THINK')
      expect(isExecutionAllowed(result.mode)).toBe(false)
    })

    it('should classify "Explain how to sell X" as THINK', async () => {
      mockCreate.mockResolvedValueOnce({
        id: 'mock-completion-id',
        object: 'chat.completion',
        created: Date.now(),
        model: 'gpt-4o-mini',
        choices: [{
          index: 0,
          message: {
            role: 'assistant',
            content: JSON.stringify({
              mode: 'THINK',
              confidence: 0.90,
              reasoning: 'User wants explanation, not execution',
              requiresClarification: false,
            }),
          },
          finish_reason: 'stop',
        }],
        usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
      })

      const result = await classifyIntent('Explain how to sell X')
      
      expect(result.mode).toBe('THINK')
      expect(isExecutionAllowed(result.mode)).toBe(false)
    })
  })

  describe('PREPARE Mode - Planning Only', () => {
    it('should classify "Draft outreach copy" as PREPARE', async () => {
      mockCreate.mockResolvedValueOnce({
        id: 'mock-completion-id',
        object: 'chat.completion',
        created: Date.now(),
        model: 'gpt-4o-mini',
        choices: [{
          index: 0,
          message: {
            role: 'assistant',
            content: JSON.stringify({
              mode: 'PREPARE',
              confidence: 0.88,
              reasoning: 'User wants drafting/preparation, not execution',
              requiresClarification: false,
            }),
          },
          finish_reason: 'stop',
        }],
        usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
      })

      const result = await classifyIntent('Draft outreach copy')
      
      expect(result.mode).toBe('PREPARE')
      expect(isExecutionAllowed(result.mode)).toBe(false)
    })
  })

  describe('EXECUTE Mode - Real Actions', () => {
    it('should classify "Send this script to 100 leads" as EXECUTE', async () => {
      mockCreate.mockResolvedValueOnce({
        id: 'mock-completion-id',
        object: 'chat.completion',
        created: Date.now(),
        model: 'gpt-4o-mini',
        choices: [{
          index: 0,
          message: {
            role: 'assistant',
            content: JSON.stringify({
              mode: 'EXECUTE',
              confidence: 0.96,
              reasoning: 'User explicitly requests sending/execution',
              requiresClarification: false,
            }),
          },
          finish_reason: 'stop',
        }],
        usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
      })

      const result = await classifyIntent('Send this script to 100 leads')
      
      expect(result.mode).toBe('EXECUTE')
      expect(isExecutionAllowed(result.mode)).toBe(true)
    })

    it('should classify "Apply to jobs" as EXECUTE', async () => {
      mockCreate.mockResolvedValueOnce({
        id: 'mock-completion-id',
        object: 'chat.completion',
        created: Date.now(),
        model: 'gpt-4o-mini',
        choices: [{
          index: 0,
          message: {
            role: 'assistant',
            content: JSON.stringify({
              mode: 'EXECUTE',
              confidence: 0.94,
              reasoning: 'User wants real-world action (applying)',
              requiresClarification: false,
            }),
          },
          finish_reason: 'stop',
        }],
        usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
      })

      const result = await classifyIntent('Apply to jobs')
      
      expect(result.mode).toBe('EXECUTE')
      expect(isExecutionAllowed(result.mode)).toBe(true)
    })
  })

  describe('Low Confidence - Clarification Required', () => {
    it('should require clarification when confidence < 0.85', async () => {
      mockCreate.mockResolvedValueOnce({
        id: 'mock-completion-id',
        object: 'chat.completion',
        created: Date.now(),
        model: 'gpt-4o-mini',
        choices: [{
          index: 0,
          message: {
            role: 'assistant',
            content: JSON.stringify({
              mode: 'THINK',
              confidence: 0.75,
              reasoning: 'Unclear intent',
              requiresClarification: true,
              clarificationQuestion: 'Do you want me to write/create content, or actually execute actions?',
            }),
          },
          finish_reason: 'stop',
        }],
        usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
      })

      const result = await classifyIntent('Help me with sales')
      
      expect(result.requiresClarification).toBe(true)
      expect(result.clarificationQuestion).toBeDefined()
    })
  })

  describe('Execution Blocked Messages', () => {
    it('should return appropriate message for THINK mode', () => {
      const message = getExecutionBlockedMessage('THINK')
      expect(message).toContain("I'm not going to take action")
      expect(message).toContain("write or explain")
    })

    it('should return appropriate message for PREPARE mode', () => {
      const message = getExecutionBlockedMessage('PREPARE')
      expect(message).toContain("I'm not going to take action")
      expect(message).toContain("plan or draft")
    })

    it('should return empty string for EXECUTE mode', () => {
      const message = getExecutionBlockedMessage('EXECUTE')
      expect(message).toBe('')
    })
  })

  describe('Execution Allowed Check', () => {
    it('should allow execution only for EXECUTE mode', () => {
      expect(isExecutionAllowed('THINK')).toBe(false)
      expect(isExecutionAllowed('PREPARE')).toBe(false)
      expect(isExecutionAllowed('EXECUTE')).toBe(true)
    })
  })

  describe('Error Handling', () => {
    it('should default to THINK mode on classification error', async () => {
      mockCreate.mockRejectedValueOnce(new Error('API error'))

      const result = await classifyIntent('Test intent')
      
      expect(result.mode).toBe('THINK') // Safe default
      expect(result.requiresClarification).toBe(true)
      expect(isExecutionAllowed(result.mode)).toBe(false)
    })

    it('should default to THINK mode on invalid response', async () => {
      mockCreate.mockResolvedValueOnce({
        id: 'mock-completion-id',
        object: 'chat.completion',
        created: Date.now(),
        model: 'gpt-4o-mini',
        choices: [{
          index: 0,
          message: {
            role: 'assistant',
            content: JSON.stringify({
              mode: 'INVALID_MODE',
              confidence: 0.5,
            }),
          },
          finish_reason: 'stop',
        }],
        usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
      })

      const result = await classifyIntent('Test intent')
      
      expect(result.mode).toBe('THINK') // Safe default
      expect(result.requiresClarification).toBe(true)
      expect(isExecutionAllowed(result.mode)).toBe(false)
    })
  })
})
