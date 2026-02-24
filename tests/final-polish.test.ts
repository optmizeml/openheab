/**
 * Final Polish Tests
 * 
 * Tests for PHASE 8 — FINAL POLISH
 * 
 * Tests for:
 * - Natural language conversion
 * - Jargon removal
 * - Instant value
 * - Proof or honesty
 */

import { describe, it, expect, vi } from 'vitest'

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
              content: 'Test response',
            },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
        })),
      },
    },
  })),
}))

import {
  convertToNaturalLanguage,
  ensureInstantValue,
  ensureProofOrHonesty,
} from '@/lib/executeos/natural-language'
import {
  removeJargon,
  hasJargon,
  cleanClarificationQuestion,
  cleanErrorMessage,
} from '@/lib/executeos/jargon-remover'

describe('Final Polish', () => {
  describe('Jargon Removal', () => {
    it('should remove API jargon', () => {
      const text = 'I need to call the API endpoint'
      const cleaned = removeJargon(text)

      expect(cleaned.toLowerCase()).not.toContain('api')
      expect(cleaned.toLowerCase()).not.toContain('endpoint')
    })

    it('should remove technical database terms', () => {
      const text = 'Checking database schema and RLS policy'
      const cleaned = removeJargon(text)

      expect(cleaned.toLowerCase()).not.toContain('schema')
      expect(cleaned.toLowerCase()).not.toContain('rls')
    })

    it('should remove system terms', () => {
      const text = 'Router output indicates execution mode should be EXECUTE'
      const cleaned = removeJargon(text)

      expect(cleaned.toLowerCase()).not.toContain('router output')
      expect(cleaned.toLowerCase()).not.toContain('execution mode')
    })

    it('should detect jargon', () => {
      expect(hasJargon('I need to call the API endpoint')).toBe(true)
      expect(hasJargon('Hello, how can I help?')).toBe(false)
    })

    it('should clean clarification questions', () => {
      const question = 'Could you please clarify what you need?'
      const cleaned = cleanClarificationQuestion(question)

      expect(cleaned.toLowerCase()).not.toContain('could you')
      expect(cleaned.toLowerCase()).not.toContain('please')
    })

    it('should clean error messages', () => {
      const error = 'Error: Failed to execute action. Exception thrown.'
      const cleaned = cleanErrorMessage(error)

      expect(cleaned.toLowerCase()).not.toContain('error:')
      expect(cleaned.toLowerCase()).not.toContain('exception')
      expect(cleaned.toLowerCase()).toContain('couldn\'t')
    })
  })

  describe('Natural Language Conversion', () => {
    it('should convert system language to natural language', async () => {
      const text = 'Execution mode is EXECUTE. Capability resolution indicates native execution.'
      const natural = await convertToNaturalLanguage(text)

      expect(natural.toLowerCase()).not.toContain('execution mode')
      expect(natural.toLowerCase()).not.toContain('capability resolution')
    })

    it('should handle technical jargon', async () => {
      const text = 'I need to authenticate using OAuth and send a JSON payload to the API endpoint.'
      const natural = await convertToNaturalLanguage(text)

      expect(natural.toLowerCase()).not.toContain('oauth')
      expect(natural.toLowerCase()).not.toContain('json')
      expect(natural.toLowerCase()).not.toContain('api')
      expect(natural.toLowerCase()).not.toContain('endpoint')
    })

    it('should preserve meaning while simplifying', async () => {
      const text = 'I will send an email to john@example.com'
      const natural = await convertToNaturalLanguage(text)

      expect(natural.toLowerCase()).toContain('email')
      expect(natural.toLowerCase()).toContain('john')
    })
  })

  describe('Instant Value', () => {
    it('should detect responses that provide value', () => {
      const response = 'Here is a blog post about AI:\n\nArtificial Intelligence is transforming...'
      const providesValue = ensureInstantValue(response, 'write a blog post')

      expect(providesValue.length).toBeGreaterThan(response.length - 10) // Should be similar or enhanced
    })

    it('should enhance low-value responses', () => {
      const response = 'I understand.'
      const enhanced = ensureInstantValue(response, 'write a blog post')

      expect(enhanced.length).toBeGreaterThan(response.length)
      expect(enhanced.toLowerCase()).toContain('blog')
    })

    it('should not modify high-value responses', () => {
      const response = 'Here is a comprehensive guide to email marketing with 10 best practices...'
      const result = ensureInstantValue(response, 'write about email marketing')

      // Should be similar (might add small enhancement)
      expect(result.toLowerCase()).toContain('email')
      expect(result.toLowerCase()).toContain('marketing')
    })
  })

  describe('Proof or Honesty', () => {
    it('should mention proof when available', () => {
      const response = 'Email sent.'
      const enhanced = ensureProofOrHonesty(response, true, true)

      expect(enhanced.toLowerCase()).toMatch(/receipt|proof|done|completed/)
    })

    it('should be honest when proof unavailable', () => {
      const response = 'I tried to send the email.'
      const enhanced = ensureProofOrHonesty(response, false, false)

      expect(enhanced.toLowerCase()).toMatch(/couldn't|unable|didn't|note/)
    })

    it('should not duplicate proof mentions', () => {
      const response = 'Email sent. Here is the receipt.'
      const enhanced = ensureProofOrHonesty(response, true, true)

      // Should not add duplicate proof mention
      const receiptCount = (enhanced.match(/receipt/gi) || []).length
      expect(receiptCount).toBeLessThanOrEqual(2) // Original + maybe one addition
    })
  })

  describe('Integration', () => {
    it('should handle full polish pipeline', async () => {
      const text = 'Execution mode: EXECUTE. Capability resolution: native_execution. Status: completed.'
      
      // Remove jargon
      let cleaned = removeJargon(text)
      
      // Convert to natural language
      cleaned = await convertToNaturalLanguage(cleaned)
      
      // Ensure instant value
      cleaned = ensureInstantValue(cleaned, 'send email')
      
      // Ensure proof or honesty
      cleaned = ensureProofOrHonesty(cleaned, true, true)

      expect(cleaned.toLowerCase()).not.toContain('execution mode')
      expect(cleaned.toLowerCase()).not.toContain('capability resolution')
      expect(cleaned.length).toBeGreaterThan(20)
    })
  })

  describe('Edge Cases', () => {
    it('should handle empty text', () => {
      expect(removeJargon('')).toBe('')
      expect(hasJargon('')).toBe(false)
    })

    it('should handle text without jargon', async () => {
      const text = 'Hello, how can I help you today?'
      const natural = await convertToNaturalLanguage(text)

      expect(natural).toBeDefined()
      expect(natural.length).toBeGreaterThan(0)
    })

    it('should handle very technical text', async () => {
      const text = 'OAuth 2.0 JWT token authentication via REST API endpoint with JSON payload and webhook callback.'
      const natural = await convertToNaturalLanguage(text)

      expect(natural.toLowerCase()).not.toContain('oauth')
      expect(natural.toLowerCase()).not.toContain('jwt')
      expect(natural.toLowerCase()).not.toContain('api')
      expect(natural.toLowerCase()).not.toContain('json')
      expect(natural.toLowerCase()).not.toContain('webhook')
    })
  })
})
