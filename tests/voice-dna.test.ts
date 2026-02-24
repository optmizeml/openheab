/**
 * Voice DNA Tests
 * 
 * Tests for PHASE 6 — STYLE & VOICE DNA
 * 
 * Tests for:
 * - Writing sample analysis
 * - Voice profile creation
 * - Voice profile application
 * - Voice extraction from messages
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  analyzeWritingSample,
  createVoiceProfile,
  getActiveVoiceProfile,
  applyVoiceProfile,
  extractVoiceFromMessage,
  storeWritingSample,
} from '@/lib/executeos/voice-dna'
import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'

// Mock Supabase with full chain support
vi.mock('@/lib/supabase/server', () => {
  const createThenableChain = () => {
    const chain: any = {
      from: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      select: vi.fn(() => chain),
      update: vi.fn(() => chain),
      delete: vi.fn(() => chain),
      eq: vi.fn(() => chain),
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

// Get the mock instance for use in tests
let mockSupabase: any
let queryChain: any

const mockOpenAI = {
  chat: {
    completions: {
      create: vi.fn(),
    },
  },
}

vi.mock('@/lib/openai', () => ({
  getOpenAIClient: vi.fn(() => mockOpenAI),
}))

describe('Voice DNA', () => {
  const testUserId = 'test-voice-user'
  const testSample = 'Hello! This is a friendly, casual message. I hope you\'re doing well. Let\'s chat soon!'

  beforeEach(async () => {
    vi.clearAllMocks()
    // Reset the OpenAI mock
    mockOpenAI.chat.completions.create.mockReset()
    // Get the mock instance
    const { createClient } = await import('@/lib/supabase/server')
    mockSupabase = await createClient() as any
    queryChain = mockSupabase.from()
  })

  describe('Writing Sample Analysis', () => {
    it('should analyze writing sample', async () => {
      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        id: 'mock-completion-id',
        object: 'chat.completion',
        created: Date.now(),
        model: 'gpt-4o-mini',
        choices: [{
          index: 0,
          message: {
            role: 'assistant',
            content: JSON.stringify({
              tone: 'friendly',
              formality: 0.2,
              averageLength: 'short',
              rhythm: 'fast',
              sentenceStructure: 'simple',
              vocabulary: 'simple',
              punctuation: 'standard',
              useOfEmojis: 'occasional',
              useOfContractions: 'always',
              activeVoice: 0.9,
              confidence: 0.95,
              reasoning: 'Casual, friendly tone with simple structure',
            }),
          },
          finish_reason: 'stop',
        }],
        usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
      })

      const analysis = await analyzeWritingSample(testSample, testUserId)

      expect(analysis.tone).toBe('friendly')
      expect(analysis.formality).toBeLessThan(0.5)
      expect(analysis.averageLength).toBe('short')
      expect(analysis.confidence).toBeGreaterThan(0.8)
    })

    it('should return default analysis on error', async () => {
      mockOpenAI.chat.completions.create.mockRejectedValueOnce(new Error('API error'))

      const analysis = await analyzeWritingSample(testSample, testUserId)

      expect(analysis).toBeDefined()
      expect(analysis.tone).toBeDefined()
      expect(analysis.formality).toBeDefined()
      expect(analysis.confidence).toBeDefined()
      expect(analysis.confidence).toBeLessThan(0.5) // Low confidence due to error (default is 0.3)
    })
  })

  describe('Voice Profile Creation', () => {
    it('should create voice profile from samples', async () => {
      const samples = [
        'Hello! This is a friendly message.',
        'Thanks for reaching out. I appreciate it!',
        'Let\'s connect soon and chat about this.',
      ]

      // Mock analysis calls
      mockOpenAI.chat.completions.create
        .mockResolvedValueOnce({
          choices: [{
            message: {
              content: JSON.stringify({
                tone: 'friendly',
                formality: 0.3,
                averageLength: 'short',
                rhythm: 'fast',
                sentenceStructure: 'simple',
                vocabulary: 'simple',
                punctuation: 'standard',
                useOfEmojis: 'occasional',
                useOfContractions: 'always',
                activeVoice: 0.9,
                confidence: 0.9,
                reasoning: 'Friendly and casual',
              }),
            },
          }],
        })
        .mockResolvedValueOnce({
          choices: [{
            message: {
              content: JSON.stringify({
                tone: 'friendly',
                formality: 0.2,
                averageLength: 'short',
                rhythm: 'fast',
                sentenceStructure: 'simple',
                vocabulary: 'simple',
                punctuation: 'standard',
                useOfEmojis: 'occasional',
                useOfContractions: 'always',
                activeVoice: 0.95,
                confidence: 0.9,
                reasoning: 'Friendly and casual',
              }),
            },
          }],
        })
        .mockResolvedValueOnce({
          choices: [{
            message: {
              content: JSON.stringify({
                tone: 'friendly',
                formality: 0.25,
                averageLength: 'short',
                rhythm: 'fast',
                sentenceStructure: 'simple',
                vocabulary: 'simple',
                punctuation: 'standard',
                useOfEmojis: 'occasional',
                useOfContractions: 'always',
                activeVoice: 0.85,
                confidence: 0.9,
                reasoning: 'Friendly and casual',
              }),
            },
          }],
        })

      // Mock insert for voice profile
      queryChain.insert.mockResolvedValue({ data: [], error: null })

      const profile = await createVoiceProfile(testUserId, 'My Personal Voice', 'personal', samples)

      expect(profile.id).toBeDefined()
      expect(profile.name).toBe('My Personal Voice')
      expect(profile.type).toBe('personal')
      expect(profile.tone).toBe('friendly')
      expect(profile.examples.length).toBeGreaterThan(0)
    })
  })

  describe('Voice Profile Application', () => {
    it('should apply voice profile to content', async () => {
      const voiceProfile = {
        id: 'test-profile',
        userId: testUserId,
        name: 'Test Voice',
        type: 'personal' as const,
        tone: 'professional' as const,
        formality: 0.8,
        averageLength: 'medium' as const,
        rhythm: 'moderate' as const,
        sentenceStructure: 'moderate' as const,
        vocabulary: 'sophisticated' as const,
        punctuation: 'standard' as const,
        useOfEmojis: 'none' as const,
        useOfContractions: 'rare' as const,
        activeVoice: 0.7,
        examples: ['This is a professional example.'],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }

      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [{
          message: {
            content: 'This is a professionally rewritten version of the content.',
          },
        }],
      })

      const originalContent = 'Hey! This is a casual message.'
      const adapted = await applyVoiceProfile(originalContent, voiceProfile)

      expect(adapted).toBeDefined()
      expect(adapted).not.toBe(originalContent)
      expect(mockOpenAI.chat.completions.create).toHaveBeenCalled()
    })
  })

  describe('Voice Extraction', () => {
    it('should extract voice instruction from message', async () => {
      const message = 'Always write like this: "Hello, this is my professional voice. I write formally and clearly."'

      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [{
          message: {
            content: JSON.stringify({
              hasVoiceInstruction: true,
              samples: ['Hello, this is my professional voice. I write formally and clearly.'],
              voiceName: null,
            }),
          },
        }],
      })

      const result = await extractVoiceFromMessage(message, testUserId)

      expect(result.hasVoiceInstruction).toBe(true)
      expect(result.samples).toBeDefined()
      expect(result.samples?.length).toBeGreaterThan(0)
    })

    it('should not extract voice from non-voice message', async () => {
      const message = 'What is the weather today?'

      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [{
          message: {
            content: JSON.stringify({
              hasVoiceInstruction: false,
            }),
          },
        }],
      })

      const result = await extractVoiceFromMessage(message, testUserId)

      expect(result.hasVoiceInstruction).toBe(false)
    })
  })

  describe('Writing Sample Storage', () => {
    it('should store writing sample', async () => {
      // Mock insert for writing sample - the function calls supabase.from('writing_samples').insert()
      queryChain.insert.mockResolvedValueOnce({ data: [], error: null })

      const sample = await storeWritingSample(testUserId, testSample, 'email')

      expect(sample.id).toBeDefined()
      expect(sample.content).toBe(testSample)
      expect(sample.source).toBe('email')
      // Verify from was called (it's called internally by the function)
      expect(mockSupabase.from).toHaveBeenCalled()
    })
  })

  describe('Edge Cases', () => {
    it('should handle empty writing sample', async () => {
      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        id: 'mock-completion-id',
        object: 'chat.completion',
        created: Date.now(),
        model: 'gpt-4o-mini',
        choices: [{
          index: 0,
          message: {
            role: 'assistant',
            content: JSON.stringify({
              tone: 'professional',
              formality: 0.5,
              averageLength: 'medium',
              rhythm: 'moderate',
              sentenceStructure: 'moderate',
              vocabulary: 'moderate',
              punctuation: 'standard',
              useOfEmojis: 'none',
              useOfContractions: 'sometimes',
              activeVoice: 0.7,
              confidence: 0.1,
              reasoning: 'Low confidence due to empty sample',
            }),
          },
          finish_reason: 'stop',
        }],
        usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
      })

      const analysis = await analyzeWritingSample('', testUserId)

      // The function should return a valid analysis object
      expect(analysis).toBeDefined()
      expect(analysis).not.toBeNull()
      if (analysis) {
        expect(analysis).toHaveProperty('confidence')
        expect(typeof analysis.confidence).toBe('number')
        expect(analysis.confidence).toBeLessThan(0.5)
      }
    })
  })
})
