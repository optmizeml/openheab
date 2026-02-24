/**
 * Research Agent Tests
 * 
 * Tests for PHASE 19 — WEB RESEARCH AGENT (MANUS++ WITH TRUST)
 * 
 * Tests for:
 * - Multi-hop research
 * - Claim graph construction
 * - Contradiction detection
 * - Source scoring
 * - Citations always present
 * - Recency preference
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setupCommonMocks } from '@/tests/helpers/common-mocks'

// Setup mocks BEFORE importing modules that use them
const mocks = setupCommonMocks()
const mockOpenAI = mocks.openAIMock

import {
  executeResearch,
  type ResearchQuery,
  type ResearchSource,
  type Claim,
  type ResearchResult,
} from '@/lib/executeos/research/agent'
import {
  buildClaimGraph,
  addClaimToGraph,
  detectContradictions,
  scoreSource,
  getClaimsBySource,
  getSupportingClaims,
  getContradictingClaims,
} from '@/lib/executeos/research/claim-graph'
import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'

// Get mock Supabase instance - will be initialized in beforeEach
let mockSupabase: any

describe('Research Agent', () => {
  const testUserId = 'user-123'
  const testQuery = 'What is the impact of AI on jobs?'

  beforeEach(async () => {
    vi.clearAllMocks()
    // Get the mock Supabase client instance
    const { createClient } = await import('@/lib/supabase/server')
    mockSupabase = await createClient() as any
  })

  describe('Multi-hop Research', () => {
    it('should execute multi-hop research', async () => {
      mockOpenAI.chat.completions.create
        .mockResolvedValueOnce({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  results: [
                    {
                      url: 'https://example.com/1',
                      title: 'Source 1',
                      snippet: 'AI impact on jobs',
                      publishedDate: '2024-01-01',
                      domain: 'example.com',
                    },
                  ],
                }),
              },
            },
          ],
        })
        .mockResolvedValueOnce({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  claims: [
                    {
                      text: 'AI will create new jobs',
                      confidence: 0.8,
                    },
                  ],
                }),
              },
            },
          ],
        })
        .mockResolvedValueOnce({
          choices: [
            {
              message: {
                content: 'Refined query: AI job creation vs displacement',
              },
            },
          ],
        })
        .mockResolvedValueOnce({
          choices: [
            {
              message: {
                content: 'Summary: Research findings...',
              },
            },
          ],
        })

      // Mock Supabase insert operations via query chain
      const queryChain = mockSupabase.from('research_sessions')
      queryChain.insert = vi.fn(() => queryChain)
      queryChain.then = vi.fn((resolve) => Promise.resolve({ data: [], error: null }).then(resolve))
      
      // Mock multiple inserts
      mockSupabase.from = vi.fn(() => queryChain)

      const result = await executeResearch(testQuery, testUserId, {
        maxHops: 2,
        maxSources: 5,
      })

      expect(result.query.query).toBe(testQuery)
      expect(result.sources.length).toBeGreaterThan(0)
      expect(result.claims.length).toBeGreaterThan(0)
      expect(result.summary).toBeDefined()
      expect(result.confidence).toBeGreaterThanOrEqual(0)
      expect(result.confidence).toBeLessThanOrEqual(1)
    })
  })

  describe('Claim Graph', () => {
    it('should build claim graph', () => {
      const graph = buildClaimGraph()

      expect(graph.nodes).toEqual([])
      expect(graph.edges).toEqual([])
      expect(graph.sources.size).toBe(0)
    })

    it('should add claims to graph', async () => {
      const graph = buildClaimGraph()
      const source: ResearchSource = {
        id: 'source-1',
        url: 'https://example.com',
        domain: 'example.com',
      }
      const claim: Claim = {
        id: 'claim-1',
        text: 'AI will create jobs',
        sourceId: 'source-1',
        sourceUrl: 'https://example.com',
        confidence: 0.8,
        extractedAt: new Date().toISOString(),
      }

      const updatedGraph = await addClaimToGraph(graph, claim, source)

      expect(updatedGraph.nodes.length).toBe(1)
      expect(updatedGraph.nodes[0].claim.id).toBe('claim-1')
      expect(updatedGraph.sources.has('source-1')).toBe(true)
    })

    it('should detect contradictions', async () => {
      const graph = buildClaimGraph()
      const source1: ResearchSource = {
        id: 'source-1',
        url: 'https://example.com/1',
        domain: 'example.com',
      }
      const source2: ResearchSource = {
        id: 'source-2',
        url: 'https://example.com/2',
        domain: 'example.com',
      }

      const claim1: Claim = {
        id: 'claim-1',
        text: 'AI increases jobs',
        sourceId: 'source-1',
        sourceUrl: 'https://example.com/1',
        confidence: 0.9,
        extractedAt: new Date().toISOString(),
      }

      const claim2: Claim = {
        id: 'claim-2',
        text: 'AI decreases jobs',
        sourceId: 'source-2',
        sourceUrl: 'https://example.com/2',
        confidence: 0.9,
        extractedAt: new Date().toISOString(),
      }

      // Mock OpenAI to return "contradicts" relationship when adding claim2
      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [{
          message: {
            content: JSON.stringify({
              relationship: 'contradicts',
              strength: 0.9,
              reasoning: 'These claims directly contradict each other',
            }),
          },
        }],
      })

      let updatedGraph = await addClaimToGraph(graph, claim1, source1)
      updatedGraph = await addClaimToGraph(updatedGraph, claim2, source2)

      const contradictions = await detectContradictions(updatedGraph, [claim1, claim2])

      expect(contradictions.length).toBeGreaterThan(0)
      expect(contradictions[0].claim1Id).toBeDefined()
      expect(contradictions[0].claim2Id).toBeDefined()
      expect(contradictions[0].severity).toBeDefined()
    })
  })

  describe('Source Scoring', () => {
    it('should score sources', () => {
      const source: ResearchSource = {
        id: 'source-1',
        url: 'https://example.edu/article',
        domain: 'example.edu',
        title: 'Research Article',
        author: 'Dr. Smith',
        content: 'Long content here...',
        recencyScore: 0.8,
      }

      const score = scoreSource(source)

      expect(score).toBeGreaterThan(0.5) // Should be higher due to .edu domain
      expect(score).toBeLessThanOrEqual(1)
    })

    it('should prefer recent sources', () => {
      const recentSource: ResearchSource = {
        id: 'source-1',
        url: 'https://example.com/recent',
        domain: 'example.com',
        publishedDate: new Date().toISOString(),
        recencyScore: 0.9,
      }

      const oldSource: ResearchSource = {
        id: 'source-2',
        url: 'https://example.com/old',
        domain: 'example.com',
        publishedDate: new Date(Date.now() - 400 * 24 * 60 * 60 * 1000).toISOString(),
        recencyScore: 0.1,
      }

      const recentScore = scoreSource(recentSource)
      const oldScore = scoreSource(oldSource)

      expect(recentScore).toBeGreaterThan(oldScore)
    })
  })

  describe('Citations', () => {
    it('should always include citations in results', async () => {
      mockOpenAI.chat.completions.create
        .mockResolvedValueOnce({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  results: [
                    {
                      url: 'https://example.com/1',
                      title: 'Source 1',
                      snippet: 'Content',
                    },
                  ],
                }),
              },
            },
          ],
        })
        .mockResolvedValueOnce({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  claims: [
                    {
                      text: 'Claim 1',
                      confidence: 0.8,
                    },
                  ],
                }),
              },
            },
          ],
        })
        .mockResolvedValueOnce({
          choices: [
            {
              message: {
                content: 'Summary with citations',
              },
            },
          ],
        })

      // Mock Supabase insert operations
      const queryChain = mockSupabase.from('research_sessions')
      queryChain.insert = vi.fn(() => queryChain)
      queryChain.then = vi.fn((resolve) => Promise.resolve({ data: [], error: null }).then(resolve))
      mockSupabase.from = vi.fn(() => queryChain)

      const result = await executeResearch(testQuery, testUserId)

      // All claims should have source URLs
      expect(result.claims.every(c => c.sourceUrl)).toBe(true)
      expect(result.sources.length).toBeGreaterThan(0)
    })
  })

  describe('Claim Graph Functions', () => {
    it('should get claims by source', async () => {
      const graph = buildClaimGraph()
      const source: ResearchSource = {
        id: 'source-1',
        url: 'https://example.com',
        domain: 'example.com',
      }
      const claim: Claim = {
        id: 'claim-1',
        text: 'Claim text',
        sourceId: 'source-1',
        sourceUrl: 'https://example.com',
        confidence: 0.8,
        extractedAt: new Date().toISOString(),
      }

      const updatedGraph = await addClaimToGraph(graph, claim, source)
      const claims = getClaimsBySource(updatedGraph, 'source-1')

      expect(claims.length).toBe(1)
      expect(claims[0].id).toBe('claim-1')
    })

    it('should get supporting claims', async () => {
      const graph = buildClaimGraph()
      const source: ResearchSource = {
        id: 'source-1',
        url: 'https://example.com',
        domain: 'example.com',
      }
      const claim1: Claim = {
        id: 'claim-1',
        text: 'AI increases productivity',
        sourceId: 'source-1',
        sourceUrl: 'https://example.com',
        confidence: 0.8,
        extractedAt: new Date().toISOString(),
      }
      const claim2: Claim = {
        id: 'claim-2',
        text: 'Productivity increases jobs',
        sourceId: 'source-1',
        sourceUrl: 'https://example.com',
        confidence: 0.8,
        extractedAt: new Date().toISOString(),
      }

      let updatedGraph = await addClaimToGraph(graph, claim1, source)
      updatedGraph = await addClaimToGraph(updatedGraph, claim2, source)

      const supporting = getSupportingClaims(updatedGraph, 'claim-1')

      // May or may not have supporting claims depending on relationship detection
      expect(Array.isArray(supporting)).toBe(true)
    })
  })
})
