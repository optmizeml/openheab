/**
 * Master Implementation Tests
 * 
 * Tests for all new capabilities across PHASES A-H
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'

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

import { deepThink } from '@/lib/executeos/deep-think-mode'
import { creativeFluency } from '@/lib/executeos/creative-fluency-mode'
import { getPersonaPreferences, updatePersonaPreferences } from '@/lib/executeos/persona-continuity'
import { openExploration } from '@/lib/executeos/open-exploration-mode'
import { analyzeVideo } from '@/lib/executeos/video-understanding'
import { analyzeAudio } from '@/lib/executeos/audio-intelligence'
import { analyzeDiagram } from '@/lib/executeos/diagram-reasoning'
import { processLongContext } from '@/lib/executeos/ultra-long-context'
import { analyzeRepository } from '@/lib/executeos/repository-reasoning'
import { analyzeDiff } from '@/lib/executeos/diff-analysis'
import { streamCognitiveResponse } from '@/lib/executeos/streaming-engine'
import { formatResponseWithUX, getModeLabel } from '@/lib/executeos/ux-enhancements'
import { generateEvaluationSuite, runEvaluationSuite } from '@/lib/executeos/continuous-evaluation'
import { waitForServer, assertServerAvailable } from './helpers/server-check'
import { TEST_TIMEOUTS } from './helpers/test-timeouts'
import { createWatchdog } from './helpers/watchdog'
import { wrapTestWithTimeout } from './helpers/test-wrapper'

const watchdog = createWatchdog('Master Implementation Tests', TEST_TIMEOUTS.WATCHDOG_INTERVAL)

describe('Master Implementation - All Phases', () => {
  beforeAll(async () => {
    watchdog.start('Waiting for dev server...')
    try {
      await waitForServer(TEST_TIMEOUTS.SERVER_START, (attempt, status) => {
        watchdog.log(`Server check attempt ${attempt}: ${status.available ? '✅ Available' : '⏳ Waiting...'}`)
      })
      watchdog.log('✅ Dev server is ready')
      await assertServerAvailable()
    } catch (error: any) {
      watchdog.stop()
      throw new Error(
        `Dev server check failed: ${error.message}\n` +
        `Make sure to start the dev server: npm run dev`
      )
    }
  }, TEST_TIMEOUTS.SERVER_START + 5000)

  afterAll(() => {
    watchdog.stop()
  })

  describe('PHASE A: Cognitive Parity', () => {
    it('Deep Think Mode - Math Proof', async () => {
      await wrapTestWithTimeout(async () => {
        const result = await deepThink({
          message: 'Prove that the sum of two even numbers is even',
          reasoningDepth: 'proof',
          domain: 'math',
          chainOfThought: true,
        })
        
        expect(result.mode).toBe('proof')
        expect(result.content).toBeDefined()
        expect(result.content.length).toBeGreaterThan(0)
        expect(result.reasoning.length).toBeGreaterThan(0)
        expect(result.confidence).toBeGreaterThan(0.5)
      }, 'Deep Think: Math Proof', watchdog)()
    })

    it('Creative Fluency Mode - Fiction', async () => {
      await wrapTestWithTimeout(async () => {
        const result = await creativeFluency({
          message: 'Write a short story about an AI that learns to paint',
          style: 'fiction',
          tone: 'whimsical',
          length: 'short',
          allowRisk: true,
        })
        
        expect(result.content).toBeDefined()
        expect(result.content.length).toBeGreaterThan(0)
        expect(result.style).toBe('fiction')
        expect(result.artisticChoices).toBeDefined()
      }, 'Creative Fluency: Fiction', watchdog)()
    })

    it('Persona Continuity', async () => {
      await wrapTestWithTimeout(async () => {
        const testUserId = 'test-user-persona'
        
        // Update preferences
        await updatePersonaPreferences(testUserId, {
          tone: 'casual',
          verbosity: 'concise',
          style: 'direct',
        })
        
        // Get preferences
        const persona = await getPersonaPreferences(testUserId)
        
        expect(persona).toBeDefined()
        expect(persona?.tone).toBe('casual')
        expect(persona?.verbosity).toBe('concise')
        expect(persona?.style).toBe('direct')
      }, 'Persona Continuity', watchdog)()
    })

    it('Streaming Response', async () => {
      await wrapTestWithTimeout(async () => {
        const { stream, metrics } = await streamCognitiveResponse(
          'You are a helpful assistant.',
          'Write a short poem',
          {}
        )
        
        // Check that stream is created
        expect(stream).toBeDefined()
        
        // Check metrics promise
        const metricsResult = await metrics
        expect(metricsResult.firstTokenLatency).toBeGreaterThan(0)
        expect(metricsResult.firstTokenLatency).toBeLessThan(5000) // Should be reasonable
      }, 'Streaming Response', watchdog)()
    })
  })

  describe('PHASE B: Exploration Parity', () => {
    it('Open Exploration Mode', async () => {
      await wrapTestWithTimeout(async () => {
        // Skip if search API not configured
        if (!process.env.SERPAPI_API_KEY && !process.env.SEARCH_API_KEY) {
          watchdog.log('⚠️  Search API not configured, skipping')
          return
        }
        
        const result = await openExploration({
          query: 'Latest AI trends',
          depth: 'medium',
          allowHypothesis: true,
        })
        
        expect(result.findings).toBeDefined()
        expect(result.noFollowThrough).toBe(true)
        expect(result.confidence).toBeGreaterThan(0)
      }, 'Open Exploration', watchdog)()
    })

    it('Video Understanding', async () => {
      await wrapTestWithTimeout(async () => {
        const result = await analyzeVideo({
          videoUrl: 'https://example.com/video.mp4',
          samplingStrategy: 'uniform',
          framesPerSecond: 1,
        })
        
        expect(result.summary).toBeDefined()
        expect(result.keyMoments).toBeDefined()
        expect(Array.isArray(result.keyMoments)).toBe(true)
      }, 'Video Understanding', watchdog)()
    })
  })

  describe('PHASE C: Multimodal Parity', () => {
    it('Audio Intelligence', async () => {
      await wrapTestWithTimeout(async () => {
        // Skip if audio API not configured
        if (!process.env.OPENAI_API_KEY) {
          watchdog.log('⚠️  OpenAI API not configured, skipping')
          return
        }
        
        const result = await analyzeAudio({
          audioUrl: 'https://example.com/audio.mp3',
        })
        
        expect(result.transcription).toBeDefined()
        expect(result.summary).toBeDefined()
        expect(result.keyPoints).toBeDefined()
      }, 'Audio Intelligence', watchdog)()
    })

    it('Diagram Reasoning', async () => {
      await wrapTestWithTimeout(async () => {
        // Create a simple test image buffer (placeholder)
        const testBuffer = Buffer.from('test')
        
        const result = await analyzeDiagram({
          imageBuffer: testBuffer,
          diagramType: 'flowchart',
          extractWorkflow: true,
        })
        
        expect(result.description).toBeDefined()
        expect(result.diagramType).toBeDefined()
        expect(result.elements).toBeDefined()
      }, 'Diagram Reasoning', watchdog)()
    })

    it('Ultra-Long Context', async () => {
      await wrapTestWithTimeout(async () => {
        // Create long content (simulate 100k+ tokens)
        const longContent = 'This is a test document. '.repeat(10000)
        
        const result = await processLongContext({
          content: longContent,
          maxTokens: 100000,
          summarizationDepth: 'deep',
          crossReference: true,
        })
        
        expect(result.summary).toBeDefined()
        expect(result.hierarchicalSummary).toBeDefined()
        expect(result.processedChunks).toBeGreaterThan(0)
        expect(result.totalTokens).toBeGreaterThan(0)
      }, 'Ultra-Long Context', watchdog)()
    })
  })

  describe('PHASE D: Coding Dominance', () => {
    it('Repository Reasoning', async () => {
      await wrapTestWithTimeout(async () => {
        const result = await analyzeRepository({
          files: [
            { path: 'test.ts', content: 'export function test() { return true; }' },
            { path: 'index.ts', content: 'import { test } from "./test";' },
          ],
          focus: 'architecture',
        })
        
        expect(result.architecture).toBeDefined()
        expect(result.dependencyGraph).toBeDefined()
        expect(result.dependencyGraph.nodes.length).toBeGreaterThan(0)
      }, 'Repository Reasoning', watchdog)()
    })

    it('Diff Analysis', async () => {
      await wrapTestWithTimeout(async () => {
        const result = await analyzeDiff({
          before: 'function old() { return 1; }',
          after: 'function new() { return 2; }',
          context: 'Refactored function',
        })
        
        expect(result.summary).toBeDefined()
        expect(result.changes).toBeDefined()
        expect(Array.isArray(result.changes)).toBe(true)
        expect(result.risks).toBeDefined()
      }, 'Diff Analysis', watchdog)()
    })
  })

  describe('PHASE G: UX Dominance', () => {
    it('Mode Labels', async () => {
      await wrapTestWithTimeout(async () => {
        const label = getModeLabel('THINK')
        
        expect(label.mode).toBe('THINK')
        expect(label.label).toBe('Thinking')
        expect(label.icon).toBeDefined()
        expect(label.color).toBeDefined()
      }, 'Mode Labels', watchdog)()
    })

    it('UX Formatting', async () => {
      await wrapTestWithTimeout(async () => {
        const result = formatResponseWithUX(
          'Execution failed due to validation error',
          'EXECUTE',
          {
            showModeLabels: true,
            calmLanguage: true,
            trustSignals: true,
            chatFirst: true,
          }
        )
        
        expect(result.content).toBeDefined()
        expect(result.content).not.toContain('validation error') // Should be replaced with calm language
        expect(result.modeLabel).toBeDefined()
      }, 'UX Formatting', watchdog)()
    })
  })

  describe('PHASE H: Quality', () => {
    it('Evaluation Suite Generation', async () => {
      await wrapTestWithTimeout(async () => {
        const suite = generateEvaluationSuite()
        
        expect(suite.length).toBeGreaterThanOrEqual(300)
        expect(suite.some(p => p.category === 'think')).toBe(true)
        expect(suite.some(p => p.category === 'explore')).toBe(true)
        expect(suite.some(p => p.category === 'execute')).toBe(true)
      }, 'Evaluation Suite', watchdog)()
    })

    it('Evaluation Suite Run', async () => {
      await wrapTestWithTimeout(async () => {
        // Run with small subset for testing
        const smallSuite = generateEvaluationSuite().slice(0, 10)
        const report = await runEvaluationSuite(smallSuite)
        
        expect(report.totalPrompts).toBe(10)
        expect(report.passed + report.failed).toBe(10)
        expect(report.passRate).toBeGreaterThanOrEqual(0)
        expect(report.passRate).toBeLessThanOrEqual(1)
      }, 'Evaluation Run', watchdog)()
    })
  })
})
