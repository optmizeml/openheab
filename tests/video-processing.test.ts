/**
 * Video Processing Tests
 * 
 * Tests for PHASE 17 — MULTIMODAL PIPELINE (VIDEO)
 * 
 * Tests for:
 * - Video processing
 * - Keyframe extraction
 * - Scene detection
 * - Timeline generation
 * - SOP extraction
 * - Risk extraction
 * - No execution steps unless explicit intent
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setupCommonMocks } from '@/tests/helpers/common-mocks'

// Setup mocks BEFORE importing modules that use them
const mocks = setupCommonMocks()

// Mock fetch
global.fetch = vi.fn()

import {
  processVideo,
  extractSOP,
  getVideoProcessing,
  convertSOPToTasks,
  createOutcomeContractFromVideo,
  generateVideoProofBundle,
  type VideoProcessing,
  type SOP,
} from '@/lib/executeos/media/video'
import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'

// Get the mock instance for use in tests
let mockSupabase: any
let queryChain: any
const mockOpenAI = mocks.openAIMock

// Mock fetch
global.fetch = vi.fn()

describe('Video Processing', () => {
  const testUserId = 'user-123'
  const testVideoUrl = 'https://example.com/video.mp4'

  beforeEach(async () => {
    vi.clearAllMocks()
    // Get the mock instance
    const { createClient } = await import('@/lib/supabase/server')
    mockSupabase = await createClient() as any
    queryChain = mockSupabase.from() // Get the query chain instance
    ;(global.fetch as any).mockResolvedValue({
      arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
    })
  })

  describe('Video Processing', () => {
    it('should process video end-to-end', async () => {
      // extractKeyframes makes 10 calls (one per keyframe at 30s intervals)
      // Add mocks for all 10 keyframe extraction calls first
      const keyframeMocks = Array.from({ length: 10 }, (_, i) => ({
        choices: [
          {
            message: {
              content: `Frame at ${i * 30}s: Scene description ${i}`,
            },
          },
        ],
      }))
      
      // Then add mocks for other processing steps
      // Note: generateTimeline doesn't make an OpenAI call, it just processes scenes
      const otherMocks = [
        // detectScenes call
        {
          choices: [
            {
              message: {
                content: JSON.stringify({
                  scenes: [
                    {
                      id: 'scene_1',
                      startTime: 0,
                      endTime: 30,
                      description: 'Introduction',
                      keyframeIndex: 0,
                    },
                  ],
                }),
              },
            },
          ],
        },
        // extractSOP call
        {
          choices: [
            {
              message: {
                content: JSON.stringify({
                  title: 'Video Procedure',
                  steps: [
                    {
                      order: 1,
                      description: 'Step 1',
                      timestamp: 0,
                    },
                  ],
                  difficulty: 'medium',
                }),
              },
            },
          ],
        },
        // extractRisks call
        {
          choices: [
            {
              message: {
                content: JSON.stringify({
                  risks: [
                    {
                      description: 'Potential safety issue',
                      severity: 'medium',
                    },
                  ],
                }),
              },
            },
          ],
        },
        // generateVideoSummary call
        {
          choices: [
            {
              message: {
                content: 'Video summary: Key points discussed...',
              },
            },
          ],
        },
      ]
      
      // Reset and set up all mocks
      mockOpenAI.chat.completions.create.mockReset()
      keyframeMocks.forEach(mock => {
        mockOpenAI.chat.completions.create.mockResolvedValueOnce(mock)
      })
      otherMocks.forEach(mock => {
        mockOpenAI.chat.completions.create.mockResolvedValueOnce(mock)
      })

      queryChain.then
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)) // Processing insert
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)) // Keyframes insert
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)) // Keyframes update
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)) // Scenes update
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)) // Timeline update
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)) // SOP update
        .mockResolvedValueOnce({ data: [], error: null }) // Risks
        .mockResolvedValueOnce({ data: [], error: null }) // Summary

      const result = await processVideo(testVideoUrl, testUserId, {
        extractKeyframes: true,
        detectScenes: true,
        generateTimeline: true,
        extractSOP: true,
        extractRisks: true,
      })

      expect(result.processing.id).toBeDefined()
      expect(result.processing.videoHash).toBeDefined()
      expect(result.proofBundle.videoHash).toBeDefined()
      expect(result.proofBundle.timestamps).toBeDefined()
    })
  })

  describe('SOP Extraction', () => {
    it('should extract SOP from video', async () => {
      const processing: VideoProcessing = {
        id: 'processing-123',
        userId: testUserId,
        videoUrl: testVideoUrl,
        videoHash: 'hash123',
        keyframes: [
          {
            timestamp: 0,
            frameUrl: 'frame1.jpg',
            description: 'Step 1: Introduction',
          },
          {
            timestamp: 30,
            frameUrl: 'frame2.jpg',
            description: 'Step 2: Main process',
          },
        ],
        scenes: [
          {
            id: 'scene_1',
            startTime: 0,
            endTime: 30,
            description: 'Introduction scene',
          },
        ],
        createdAt: new Date().toISOString(),
      }

      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [
          {
            message: {
              content: JSON.stringify({
                title: 'Video Procedure',
                steps: [
                  {
                    order: 1,
                    description: 'Step 1: Introduction',
                    timestamp: 0,
                  },
                  {
                    order: 2,
                    description: 'Step 2: Main process',
                    timestamp: 30,
                  },
                ],
                difficulty: 'medium',
              }),
            },
          },
        ],
      })

      const sop = await extractSOP(processing, testUserId)

      expect(sop.title).toBe('Video Procedure')
      expect(sop.steps.length).toBeGreaterThan(0)
      expect(sop.difficulty).toBe('medium')
    })
  })

  describe('SOP to Tasks Conversion', () => {
    it('should convert SOP to tasks with approval requirement', async () => {
      const sop: SOP = {
        title: 'Video Procedure',
        steps: [
          {
            id: 'step_1',
            order: 1,
            description: 'Step 1: Introduction',
            timestamp: 0,
          },
          {
            id: 'step_2',
            order: 2,
            description: 'Step 2: Main process',
            timestamp: 30,
          },
        ],
        difficulty: 'medium',
      }

      const result = await convertSOPToTasks(sop, 'processing-123', testUserId, true)

      expect(result.tasks.length).toBe(2)
      expect(result.requiresApproval).toBe(true)
      expect(result.tasks[0].title).toBe('Step 1: Introduction')
    })

    it('should not create execution steps without explicit intent', async () => {
      const sop: SOP = {
        title: 'Video Procedure',
        steps: [
          {
            id: 'step_1',
            order: 1,
            description: 'Step 1: Introduction',
            timestamp: 0,
          },
        ],
        difficulty: 'medium',
      }

      // Converting SOP to tasks should require approval
      const result = await convertSOPToTasks(sop, 'processing-123', testUserId, true)

      // Tasks are created but require approval
      expect(result.requiresApproval).toBe(true)
      // In EXECUTE mode, this would be gated by explicit intent + approvals
    })
  })

  describe('Get Video Processing', () => {
    it('should get video processing by ID', async () => {
      queryChain.single.mockResolvedValueOnce({
        data: {
          id: 'processing-123',
          user_id: testUserId,
          video_url: testVideoUrl,
          video_hash: 'hash123',
          duration: 120,
          resolution: JSON.stringify({ width: 1920, height: 1080 }),
          format: 'mp4',
          keyframes: JSON.stringify([]),
          scenes: JSON.stringify([]),
          timeline: JSON.stringify([]),
          sop: JSON.stringify({ title: 'Procedure', steps: [] }),
          risks: JSON.stringify([]),
          summary: 'Video summary',
          created_at: new Date().toISOString(),
        },
        error: null,
      })

      const processing = await getVideoProcessing('processing-123')

      expect(processing).not.toBeNull()
      expect(processing?.id).toBe('processing-123')
      expect(processing?.summary).toBe('Video summary')
    })
  })

  describe('Proof Bundle', () => {
    it('should generate proof bundle with video hash and timestamps', () => {
      const processing: VideoProcessing = {
        id: 'processing-123',
        userId: testUserId,
        videoUrl: testVideoUrl,
        videoHash: 'video-hash-123',
        keyframes: [
          {
            timestamp: 0,
            frameUrl: 'frame1.jpg',
            description: 'Frame 1',
          },
        ],
        scenes: [
          {
            id: 'scene_1',
            startTime: 0,
            endTime: 30,
            description: 'Scene 1',
          },
        ],
        timeline: [
          {
            timestamp: 0,
            event: 'Scene start',
            description: 'Introduction',
          },
        ],
        sop: {
          title: 'Procedure',
          steps: [
            {
              id: 'step_1',
              order: 1,
              description: 'Step 1',
            },
          ],
          difficulty: 'medium',
        },
        risks: [
          {
            id: 'risk_1',
            description: 'Risk 1',
            severity: 'medium',
          },
        ],
        summary: 'Video summary',
        createdAt: new Date().toISOString(),
      }

      const proofBundle = {
        videoHash: 'video-hash-123',
        keyframeHashes: ['hash1', 'hash2'],
        timelineHash: 'timeline-hash',
        timestamps: {
          uploaded: new Date().toISOString(),
          processed: new Date().toISOString(),
          keyframesExtracted: new Date().toISOString(),
          sopExtracted: new Date().toISOString(),
        },
        metadata: {
          duration: 120,
          sceneCount: 1,
          stepCount: 1,
          riskCount: 1,
        },
      }

      const result = generateVideoProofBundle(processing, proofBundle)

      expect(result.videoHash).toBe('video-hash-123')
      expect(result.keyframeHashes).toBeDefined()
      expect(result.timelineHash).toBeDefined()
      expect(result.timestamps).toBeDefined()
      expect(result.artifacts.keyframeCount).toBe(1)
      expect(result.artifacts.sceneCount).toBe(1)
      expect(result.artifacts.sopSteps).toBe(1)
      expect(result.artifacts.riskCount).toBe(1)
    })
  })

  describe('Timeline Generation', () => {
    it('should generate timeline from scenes', async () => {
      const processing: VideoProcessing = {
        id: 'processing-123',
        userId: testUserId,
        videoUrl: testVideoUrl,
        videoHash: 'hash123',
        scenes: [
          {
            id: 'scene_1',
            startTime: 0,
            endTime: 30,
            description: 'Introduction',
            category: 'intro',
          },
          {
            id: 'scene_2',
            startTime: 30,
            endTime: 60,
            description: 'Main content',
            category: 'content',
          },
        ],
        createdAt: new Date().toISOString(),
      }

      // Set up mocks for timeline generation test
      // extractKeyframes makes calls (if enabled)
      const keyframeMocks = Array.from({ length: 10 }, (_, i) => ({
        choices: [
          {
            message: {
              content: `Frame at ${i * 30}s: Scene description ${i}`,
            },
          },
        ],
      }))
      
      mockOpenAI.chat.completions.create.mockReset()
      keyframeMocks.forEach(mock => {
        mockOpenAI.chat.completions.create.mockResolvedValueOnce(mock)
      })
      
      // Mock detectScenes call
      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [
          {
            message: {
              content: JSON.stringify({
                scenes: [
                  {
                    id: 'scene_1',
                    startTime: 0,
                    endTime: 30,
                    description: 'Introduction',
                    category: 'intro',
                  },
                  {
                    id: 'scene_2',
                    startTime: 30,
                    endTime: 60,
                    description: 'Main content',
                    category: 'content',
                  },
                ],
              }),
            },
          },
        ],
      })
      
      queryChain.then
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))

      // Timeline generation is internal, but we can test via processVideo
      const result = await processVideo(testVideoUrl, testUserId, {
        generateTimeline: true,
        extractKeyframes: true,
        detectScenes: true,
      })

      // Timeline should be generated from scenes
      expect(result.processing.timeline).toBeDefined()
    })
  })
})
