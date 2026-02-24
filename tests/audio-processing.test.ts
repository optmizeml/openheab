/**
 * Audio Processing Tests
 * 
 * Tests for PHASE 16 — MULTIMODAL PIPELINE (AUDIO)
 * 
 * Tests for:
 * - Audio transcription
 * - Diarization
 * - Summarization
 * - Action item extraction
 * - Proof bundle generation
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  transcribeAudio,
  summarizeTranscript,
  extractActionItems,
  processAudio,
  getTranscript,
  getActionItemsForTranscript,
  createOutcomeContractFromAudio,
  generateAudioProofBundle,
  type AudioTranscript,
  type ActionItem,
} from '@/lib/executeos/media/audio'
import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'

// Mock Supabase - create mock inside factory to avoid hoisting issues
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
  
  const deleteUpdateChain: any = {
    eq: vi.fn(() => deleteUpdateChain),
    neq: vi.fn(() => deleteUpdateChain),
    gt: vi.fn(() => deleteUpdateChain),
    gte: vi.fn(() => deleteUpdateChain),
    lt: vi.fn(() => deleteUpdateChain),
    lte: vi.fn(() => deleteUpdateChain),
    like: vi.fn(() => deleteUpdateChain),
    ilike: vi.fn(() => deleteUpdateChain),
    is: vi.fn(() => deleteUpdateChain),
    in: vi.fn(() => deleteUpdateChain),
    contains: vi.fn(() => deleteUpdateChain),
    or: vi.fn(() => deleteUpdateChain),
    and: vi.fn(() => deleteUpdateChain),
    then: vi.fn((resolve) => Promise.resolve({ data: null, error: null }).then(resolve)),
    catch: vi.fn((reject) => Promise.resolve({ data: null, error: null }).catch(reject)),
  }
  
  const queryChain = createThenableChain()
  queryChain.update = vi.fn(() => deleteUpdateChain)
  queryChain.delete = vi.fn(() => deleteUpdateChain)
  
  const mockSupabase: any = {
    from: vi.fn(() => queryChain),
    insert: vi.fn(() => queryChain),
    select: vi.fn(() => queryChain),
    update: vi.fn(() => deleteUpdateChain),
    delete: vi.fn(() => deleteUpdateChain),
    eq: vi.fn(() => queryChain),
    neq: vi.fn(() => queryChain),
    gt: vi.fn(() => queryChain),
    gte: vi.fn(() => queryChain),
    lt: vi.fn(() => queryChain),
    lte: vi.fn(() => queryChain),
    like: vi.fn(() => queryChain),
    ilike: vi.fn(() => queryChain),
    is: vi.fn(() => queryChain),
    in: vi.fn(() => queryChain),
    contains: vi.fn(() => queryChain),
    or: vi.fn(() => queryChain),
    and: vi.fn(() => queryChain),
      order: vi.fn(() => queryChain), // order() returns chain, then resolves via then()
    limit: vi.fn(() => queryChain),
    range: vi.fn(() => queryChain),
    single: vi.fn(() => Promise.resolve({ data: null, error: null })),
    maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
    storage: {
      from: vi.fn(() => ({
        upload: vi.fn(),
        getPublicUrl: vi.fn(() => ({ data: { publicUrl: 'https://example.com/audio.mp3' } })),
      })),
    },
    auth: {
      getUser: vi.fn(() => ({ data: { user: { id: 'user-123' } } })),
    },
  }
  
  return {
    createClient: vi.fn(async () => mockSupabase),
  }
})

// Get the mock instance for use in tests
let mockSupabase: any
let queryChain: any

// Mock OpenAI
const mockOpenAI = {
  audio: {
    transcriptions: {
      create: vi.fn(),
    },
  },
  chat: {
    completions: {
      create: vi.fn(),
    },
  },
}

vi.mock('@/lib/openai', () => ({
  getOpenAIClient: vi.fn(() => mockOpenAI),
}))

// Mock fetch
global.fetch = vi.fn()

describe('Audio Processing', () => {
  const testUserId = 'user-123'
  const testAudioUrl = 'https://example.com/audio.mp3'

  beforeEach(async () => {
    vi.clearAllMocks()
    // Get the mock instance
    const { createClient } = await import('@/lib/supabase/server')
    mockSupabase = await createClient() as any
    queryChain = mockSupabase.from() // Get the query chain instance
    // Reset then() mock to default behavior - return empty array by default
    // But allow individual tests to override with mockImplementationOnce
    queryChain.then.mockReset()
    queryChain.then.mockImplementation((resolve: (value: any) => void) => {
      return Promise.resolve({ data: [], error: null }).then(resolve)
    })
    ;(global.fetch as any).mockResolvedValue({
      arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
    })
  })

  describe('Transcription', () => {
    it('should transcribe audio', async () => {
      mockOpenAI.audio.transcriptions.create.mockResolvedValueOnce({
        text: 'This is a test transcript.',
        duration: 10.5,
        language: 'en',
        segments: [
          { start: 0, end: 5, text: 'This is a test' },
          { start: 5, end: 10.5, text: 'transcript.' },
        ],
      })

      queryChain.then
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)) // Insert
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)) // Update

      const transcript = await transcribeAudio(testAudioUrl, testUserId)

      expect(transcript.transcript).toBe('This is a test transcript.')
      expect(transcript.duration).toBe(10.5)
      expect(transcript.language).toBe('en')
      expect(transcript.audioHash).toBeDefined()
    })

    it('should diarize transcript if requested', async () => {
      mockOpenAI.audio.transcriptions.create.mockResolvedValueOnce({
        text: 'Speaker 1: Hello. Speaker 2: Hi there.',
        duration: 5,
        language: 'en',
        segments: [
          { start: 0, end: 2, text: 'Hello' },
          { start: 2, end: 5, text: 'Hi there' },
        ],
      })

      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [
          {
            message: {
              content: JSON.stringify({
                segments: [
                  { speaker: 'Speaker 1', startTime: 0, endTime: 2, text: 'Hello', confidence: 0.9 },
                  { speaker: 'Speaker 2', startTime: 2, endTime: 5, text: 'Hi there', confidence: 0.9 },
                ],
              }),
            },
          },
        ],
      })

      queryChain.then
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)) // Insert
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)) // Update

      const transcript = await transcribeAudio(testAudioUrl, testUserId, { diarize: true })

      expect(transcript.diarization).toBeDefined()
      expect(transcript.diarization?.length).toBeGreaterThan(0)
    })
  })

  describe('Summarization', () => {
    it('should summarize transcript', async () => {
      const transcript: AudioTranscript = {
        id: 'transcript-123',
        userId: testUserId,
        audioUrl: testAudioUrl,
        audioHash: 'hash123',
        transcript: 'Long transcript text here...',
        createdAt: new Date().toISOString(),
      }

      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [
          {
            message: {
              content: 'Summary: Key points discussed...',
            },
          },
        ],
      })

      mockSupabase.update.mockResolvedValueOnce({ data: [], error: null })

      const summary = await summarizeTranscript(transcript)

      expect(summary).toBe('Summary: Key points discussed...')
    })
  })

  describe('Action Item Extraction', () => {
    it('should extract action items from transcript', async () => {
      const transcript: AudioTranscript = {
        id: 'transcript-123',
        userId: testUserId,
        audioUrl: testAudioUrl,
        audioHash: 'hash123',
        transcript: 'We need to follow up on the project. John will send the report by Friday.',
        createdAt: new Date().toISOString(),
      }

      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [
          {
            message: {
              content: JSON.stringify({
                actionItems: [
                  {
                    text: 'Follow up on the project',
                    priority: 'high',
                  },
                  {
                    text: 'Send the report by Friday',
                    speaker: 'John',
                    assignedTo: 'John',
                    dueDate: '2024-01-05',
                    priority: 'medium',
                  },
                ],
              }),
            },
          },
        ],
      })

      queryChain.then
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)) // Insert
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)) // Update

      const actionItems = await extractActionItems(transcript)

      expect(actionItems.length).toBeGreaterThan(0)
      expect(actionItems[0].text).toBeDefined()
    })
  })

  describe('Full Processing Pipeline', () => {
    it('should process audio end-to-end', async () => {
      mockOpenAI.audio.transcriptions.create.mockResolvedValueOnce({
        text: 'Meeting transcript with action items.',
        duration: 30,
        language: 'en',
        segments: [],
      })

      mockOpenAI.chat.completions.create
        .mockResolvedValueOnce({
          choices: [
            {
              message: {
                content: 'Summary: Meeting discussed project status.',
              },
            },
          ],
        })
        .mockResolvedValueOnce({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  actionItems: [
                    {
                      text: 'Follow up on project',
                      priority: 'high',
                    },
                  ],
                }),
              },
            },
          ],
        })

      queryChain.then
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)) // Transcript insert
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)) // Action items insert
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)) // Summary update
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)) // Action items update

      const result = await processAudio(testAudioUrl, testUserId, {
        summarize: true,
        extractActionItems: true,
      })

      expect(result.transcript.transcript).toBeDefined()
      expect(result.transcript.summary).toBeDefined()
      expect(result.transcript.actionItems).toBeDefined()
      expect(result.proofBundle.transcriptHash).toBeDefined()
      expect(result.proofBundle.audioHash).toBeDefined()
      expect(result.proofBundle.timestamps).toBeDefined()
    })
  })

  describe('Proof Bundle', () => {
    it('should generate proof bundle with transcript hash and timestamps', () => {
      const transcript: AudioTranscript = {
        id: 'transcript-123',
        userId: testUserId,
        audioUrl: testAudioUrl,
        audioHash: 'audio-hash-123',
        transcript: 'Test transcript',
        duration: 30,
        language: 'en',
        createdAt: new Date().toISOString(),
      }

      const actionItems: ActionItem[] = [
        {
          id: 'action-1',
          text: 'Follow up on project',
          priority: 'high',
          extractedAt: new Date().toISOString(),
        },
      ]

      const proofBundle = generateAudioProofBundle(transcript, actionItems)

      expect(proofBundle.transcriptHash).toBeDefined()
      expect(proofBundle.audioHash).toBe('audio-hash-123')
      expect(proofBundle.timestamps).toBeDefined()
      expect(proofBundle.metadata.duration).toBe(30)
      expect(proofBundle.artifacts.transcript).toBeDefined()
      expect(proofBundle.artifacts.actionItems).toBeDefined()
    })
  })

  describe('Get Transcript', () => {
    it('should get transcript by ID', async () => {
      queryChain.single.mockResolvedValueOnce({
        data: {
          id: 'transcript-123',
          user_id: testUserId,
          audio_url: testAudioUrl,
          audio_hash: 'hash123',
          transcript: 'Test transcript',
          diarization: null,
          summary: 'Test summary',
          action_items: JSON.stringify([]),
          duration: 30,
          language: 'en',
          created_at: new Date().toISOString(),
        },
        error: null,
      })

      const transcript = await getTranscript('transcript-123')

      expect(transcript).not.toBeNull()
      expect(transcript?.id).toBe('transcript-123')
      expect(transcript?.transcript).toBe('Test transcript')
    })
  })

  describe('Get Action Items', () => {
    it('should get action items for transcript', async () => {
      // The function calls: from('audio_action_items').select('*').eq('transcript_id', id).order('timestamp', { ascending: true })
      // order() returns the chain, and the chain needs to resolve via then() or await
      // Override the default then() mock for this test
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => {
        return Promise.resolve({
          data: [
            {
              id: 'action-1',
              transcript_id: 'transcript-123',
              user_id: testUserId,
              text: 'Follow up on project',
              speaker: 'Speaker 1',
              timestamp: 10.5,
              priority: 'high',
              assigned_to: null,
              due_date: null,
              extracted_at: new Date().toISOString(),
            },
          ],
          error: null,
        }).then(resolve)
      })

      const actionItems = await getActionItemsForTranscript('transcript-123')

      expect(actionItems.length).toBeGreaterThan(0)
      expect(actionItems[0].text).toBe('Follow up on project')
      expect(actionItems[0].priority).toBe('high')
    })
  })
})
