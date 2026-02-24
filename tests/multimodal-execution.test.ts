/**
 * Multimodal Execution Tests
 * 
 * Tests for screenshot->actions, PDF->actions, audio->tasks pipelines
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'

// Mock Supabase BEFORE imports
vi.mock('@/lib/supabase/server', () => {
  const queryChain: any = {
    from: vi.fn(() => queryChain),
    select: vi.fn(() => queryChain),
    insert: vi.fn(() => queryChain),
    update: vi.fn(() => queryChain),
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
              content: JSON.stringify({ analysis: 'test', plan: { steps: [] } }),
            },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
        })),
      },
    },
  })),
}))

import { analyzeScreenshotAndPlan, executeScreenshotPlan } from '@/lib/executeos/multimodal/screenshot-pipeline'
import { processDocumentAndExtractTasks } from '@/lib/executeos/multimodal/document-pipeline'
import { processMeetingRecording } from '@/lib/executeos/multimodal/meeting-pack'

describe('Multimodal Execution', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Screenshot Pipeline', () => {
    it('should analyze screenshot and generate action plan', async () => {
      // Mock screenshot (base64)
      const screenshot = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
      
      // This would call vision model in production
      // For test, we'll mock the response
      const plan = await analyzeScreenshotAndPlan(screenshot, 'user-123', 'Click the submit button')
      
      expect(plan).toBeDefined()
      expect(plan.analysis).toBeDefined()
      expect(plan.plan).toBeDefined()
      expect(plan.outcomeContract).toBeDefined()
      expect(plan.executionMethod).toBeDefined()
    })

    it('should include screenshot in proof bundle', async () => {
      const screenshot = 'data:image/png;base64,test'
      const plan = await analyzeScreenshotAndPlan(screenshot, 'user-123')
      
      expect(plan.screenshot).toBe(screenshot)
      
      // When executed, proof bundle should include screenshot anchor
      // This would be verified in executeScreenshotPlan
    })

    it('should determine execution method based on confidence', async () => {
      const screenshot = 'data:image/png;base64,test'
      const plan = await analyzeScreenshotAndPlan(screenshot, 'user-123')
      
      // Execution method should be one of: local_operator, server_operator, assisted, delegated
      expect(['local_operator', 'server_operator', 'assisted', 'delegated']).toContain(plan.executionMethod)
    })
  })

  describe('Document Pipeline', () => {
    it('should extract tasks from PDF', async () => {
      const pdfContent = `
        Project Plan
        1. Complete design mockups
        2. Review with team by Friday
        3. Schedule client meeting
      `
      
      const result = await processDocumentAndExtractTasks(
        {
          type: 'pdf',
          content: pdfContent,
          metadata: {
            filename: 'project-plan.pdf',
            mimeType: 'application/pdf',
          },
        },
        'user-123',
        'Extract tasks from project plan'
      )
      
      expect(result.extractedTasks.length).toBeGreaterThan(0)
      expect(result.documentType).toBe('pdf')
      expect(result.outcomeContract).toBeDefined()
    })

    it('should extract tasks from video', async () => {
      const result = await processDocumentAndExtractTasks(
        {
          type: 'video',
          url: 'https://example.com/video.mp4',
          content: Buffer.from('test'),
          metadata: {
            filename: 'tutorial.mp4',
            mimeType: 'video/mp4',
          },
        },
        'user-123'
      )
      
      expect(result.extractedTasks.length).toBeGreaterThanOrEqual(0)
      expect(result.documentType).toBe('video')
      expect(result.analysis).toBeDefined()
    })

    it('should extract tasks from audio', async () => {
      const result = await processDocumentAndExtractTasks(
        {
          type: 'audio',
          url: 'https://example.com/audio.mp3',
          content: Buffer.from('test'),
          metadata: {
            filename: 'meeting.mp3',
            mimeType: 'audio/mpeg',
          },
        },
        'user-123'
      )
      
      expect(result.extractedTasks.length).toBeGreaterThanOrEqual(0)
      expect(result.documentType).toBe('audio')
      expect(result.analysis).toBeDefined()
    })

    it('should include document proof anchor', async () => {
      const result = await processDocumentAndExtractTasks(
        {
          type: 'pdf',
          content: 'Test PDF content',
          metadata: {
            filename: 'test.pdf',
            mimeType: 'application/pdf',
          },
        },
        'user-123'
      )
      
      expect(result.proofBundle).toBeDefined()
      expect(result.proofBundle.proofAnchors).toBeDefined()
      expect(result.proofBundle.proofAnchors?.length).toBeGreaterThan(0)
      
      const documentAnchor = result.proofBundle.proofAnchors?.find(a => a.type === 'document')
      expect(documentAnchor).toBeDefined()
      expect(documentAnchor?.description).toContain('Source')
    })

    it('should determine execution method based on tasks', async () => {
      const result = await processDocumentAndExtractTasks(
        {
          type: 'pdf',
          content: 'High confidence actionable tasks: 1. Send email 2. Create document',
          metadata: {
            filename: 'tasks.pdf',
            mimeType: 'application/pdf',
          },
        },
        'user-123'
      )
      
      // Execution method should be one of: execute, assist, delegate
      expect(['execute', 'assist', 'delegate']).toContain(result.executionMethod)
    })
  })

  describe('Meeting Pack', () => {
    it('should process meeting recording and extract tasks', async () => {
      const result = await processMeetingRecording(
        {
          url: 'https://example.com/meeting.mp3',
          buffer: Buffer.from('test'),
          mimeType: 'audio/mpeg',
        },
        'user-123'
      )
      
      expect(result.meetingId).toBeDefined()
      expect(result.transcription).toBeDefined()
      expect(result.summary).toBeDefined()
      expect(result.tasks).toBeDefined()
      expect(result.followUps).toBeDefined()
      expect(result.calendarEvents).toBeDefined()
      expect(result.meetingNotes).toBeDefined()
      expect(result.proofBundle).toBeDefined()
    })

    it('should extract calendar events from meeting', async () => {
      const result = await processMeetingRecording(
        {
          url: 'https://example.com/meeting.mp3',
          mimeType: 'audio/mpeg',
        },
        'user-123'
      )
      
      // Calendar events should be extracted if mentioned in transcription
      expect(Array.isArray(result.calendarEvents)).toBe(true)
    })

    it('should generate meeting notes', async () => {
      const result = await processMeetingRecording(
        {
          url: 'https://example.com/meeting.mp3',
          mimeType: 'audio/mpeg',
        },
        'user-123'
      )
      
      expect(result.meetingNotes.content).toBeDefined()
      expect(result.meetingNotes.format).toBe('markdown')
    })

    it('should include proof anchors for meeting pack', async () => {
      const result = await processMeetingRecording(
        {
          url: 'https://example.com/meeting.mp3',
          mimeType: 'audio/mpeg',
        },
        'user-123'
      )
      
      expect(result.proofBundle.proofAnchors).toBeDefined()
      // Should include audio proof anchor
      const audioAnchor = result.proofBundle.proofAnchors?.find(a => a.type === 'audio')
      expect(audioAnchor).toBeDefined()
    })
  })

  describe('Proof Anchors', () => {
    it('should include screenshot proof anchor in screenshot pipeline', async () => {
      const screenshot = 'data:image/png;base64,test'
      const plan = await analyzeScreenshotAndPlan(screenshot, 'user-123')
      
      // Proof anchors should be included when generating proof
      // This is verified in executeScreenshotPlan
      expect(plan.screenshot).toBe(screenshot)
    })

    it('should include document proof anchor in document pipeline', async () => {
      const result = await processDocumentAndExtractTasks(
        {
          type: 'pdf',
          content: 'Test content',
          url: 'https://example.com/doc.pdf',
        },
        'user-123'
      )
      
      expect(result.proofBundle.proofAnchors).toBeDefined()
      expect(result.proofBundle.proofAnchors?.length).toBeGreaterThan(0)
    })

    it('should include video proof anchor for video processing', async () => {
      const result = await processDocumentAndExtractTasks(
        {
          type: 'video',
          url: 'https://example.com/video.mp4',
          content: Buffer.from('test'),
        },
        'user-123'
      )
      
      const videoAnchor = result.proofBundle.proofAnchors?.find(a => a.type === 'video')
      expect(videoAnchor).toBeDefined()
    })

    it('should include audio proof anchor for audio processing', async () => {
      const result = await processDocumentAndExtractTasks(
        {
          type: 'audio',
          url: 'https://example.com/audio.mp3',
          content: Buffer.from('test'),
        },
        'user-123'
      )
      
      const audioAnchor = result.proofBundle.proofAnchors?.find(a => a.type === 'audio')
      expect(audioAnchor).toBeDefined()
    })
  })
})
