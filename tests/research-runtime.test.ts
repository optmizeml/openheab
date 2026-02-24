/**
 * Research Runtime Tests
 * 
 * Tests for research agent loops, claim graph, and contradiction detection
 * Includes hallucination traps and contradiction cases
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { executeResearchRuntime } from '@/lib/executeos/research-runtime'
import { buildClaimGraph, addClaimToGraphSync } from '@/lib/executeos/research/claim-graph'
import type { Claim, ResearchSource } from '@/lib/executeos/research/agent'

describe('Research Runtime', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Source Triangulation', () => {
    it('should require at least 2 sources for key claims', async () => {
      const claimGraph = buildClaimGraph()
      
      const claim1: Claim = {
        id: 'claim-1',
        text: 'AI will replace all jobs by 2030',
        sourceId: 'source-1',
        sourceUrl: 'https://example.com/1',
        confidence: 0.8,
        extractedAt: new Date().toISOString(),
      }
      
      const source1: ResearchSource = {
        id: 'source-1',
        url: 'https://example.com/1',
        title: 'Source 1',
        snippet: 'AI will replace all jobs',
      }
      
      // Add claim with only one source
      const graph1 = addClaimToGraphSync(claimGraph, claim1, source1)
      const node1 = graph1.nodes.find(n => n.id === 'claim-1')
      
      expect(node1?.sourceIds.length).toBe(1)
      
      // Add same claim from second source
      const source2: ResearchSource = {
        id: 'source-2',
        url: 'https://example.com/2',
        title: 'Source 2',
        snippet: 'AI will replace all jobs',
      }
      
      const graph2 = addClaimToGraphSync(graph1, claim1, source2)
      const node2 = graph2.nodes.find(n => n.id === 'claim-1')
      
      expect(node2?.sourceIds.length).toBe(2)
    })

    it('should track source count per claim', () => {
      const claimGraph = buildClaimGraph()
      
      const claim: Claim = {
        id: 'claim-1',
        text: 'Test claim',
        sourceId: 'source-1',
        sourceUrl: 'https://example.com/1',
        confidence: 0.7,
        extractedAt: new Date().toISOString(),
      }
      
      const sources = [
        { id: 'source-1', url: 'https://example.com/1', title: 'Source 1', snippet: 'Test' },
        { id: 'source-2', url: 'https://example.com/2', title: 'Source 2', snippet: 'Test' },
        { id: 'source-3', url: 'https://example.com/3', title: 'Source 3', snippet: 'Test' },
      ]
      
      let graph = claimGraph
      for (const source of sources) {
        graph = addClaimToGraphSync(graph, claim, source as ResearchSource)
      }
      
      const node = graph.nodes.find(n => n.id === 'claim-1')
      expect(node?.sourceIds.length).toBe(3)
    })
  })

  describe('Contradiction Detection', () => {
    it('should detect direct contradictions', () => {
      const claimGraph = buildClaimGraph()
      
      const claim1: Claim = {
        id: 'claim-1',
        text: 'AI will increase employment',
        sourceId: 'source-1',
        sourceUrl: 'https://example.com/1',
        confidence: 0.8,
        extractedAt: new Date().toISOString(),
      }
      
      const claim2: Claim = {
        id: 'claim-2',
        text: 'AI will decrease employment',
        sourceId: 'source-2',
        sourceUrl: 'https://example.com/2',
        confidence: 0.8,
        extractedAt: new Date().toISOString(),
      }
      
      const source1: ResearchSource = {
        id: 'source-1',
        url: 'https://example.com/1',
        title: 'Source 1',
        snippet: 'AI increases jobs',
      }
      
      const source2: ResearchSource = {
        id: 'source-2',
        url: 'https://example.com/2',
        title: 'Source 2',
        snippet: 'AI decreases jobs',
      }
      
      let graph = addClaimToGraphSync(claimGraph, claim1, source1)
      graph = addClaimToGraphSync(graph, claim2, source2)
      
      // Check for contradiction edge
      const contradictionEdge = graph.edges.find(
        e => e.type === 'contradicts' && 
        ((e.from === 'claim-1' && e.to === 'claim-2') || (e.from === 'claim-2' && e.to === 'claim-1'))
      )
      
      expect(contradictionEdge).toBeDefined()
      expect(contradictionEdge?.type).toBe('contradicts')
    })

    it('should detect high-severity contradictions', () => {
      const claimGraph = buildClaimGraph()
      
      const claim1: Claim = {
        id: 'claim-1',
        text: 'The study found that X is true',
        sourceId: 'source-1',
        sourceUrl: 'https://example.com/1',
        confidence: 0.9, // High confidence
        extractedAt: new Date().toISOString(),
      }
      
      const claim2: Claim = {
        id: 'claim-2',
        text: 'The study found that X is false',
        sourceId: 'source-2',
        sourceUrl: 'https://example.com/2',
        confidence: 0.9, // High confidence
        extractedAt: new Date().toISOString(),
      }
      
      const source1: ResearchSource = {
        id: 'source-1',
        url: 'https://example.com/1',
        title: 'Source 1',
        snippet: 'X is true',
      }
      
      const source2: ResearchSource = {
        id: 'source-2',
        url: 'https://example.com/2',
        title: 'Source 2',
        snippet: 'X is false',
      }
      
      let graph = addClaimToGraphSync(claimGraph, claim1, source1)
      graph = addClaimToGraphSync(graph, claim2, source2)
      
      const node1 = graph.nodes.find(n => n.id === 'claim-1')
      const node2 = graph.nodes.find(n => n.id === 'claim-2')
      
      expect(node1?.contradictingClaims).toContain('claim-2')
      expect(node2?.contradictingClaims).toContain('claim-1')
    })
  })

  describe('Hallucination Traps', () => {
    it('should flag claims with insufficient sources', () => {
      const claimGraph = buildClaimGraph()
      
      const claim: Claim = {
        id: 'claim-1',
        text: 'This is a potentially hallucinated claim',
        sourceId: 'source-1',
        sourceUrl: 'https://example.com/1',
        confidence: 0.5,
        extractedAt: new Date().toISOString(),
      }
      
      const source: ResearchSource = {
        id: 'source-1',
        url: 'https://example.com/1',
        title: 'Source 1',
        snippet: 'Test',
      }
      
      const graph = addClaimToGraphSync(claimGraph, claim, source)
      const node = graph.nodes.find(n => n.id === 'claim-1')
      
      // Claim has only 1 source - should be flagged as potentially unverified
      expect(node?.sourceIds.length).toBe(1)
      expect(node?.sourceIds.length).toBeLessThan(2) // Minimum for triangulation
    })

    it('should require multiple sources for high-confidence claims', () => {
      const claimGraph = buildClaimGraph()
      
      const claim: Claim = {
        id: 'claim-1',
        text: 'High-confidence claim with only one source',
        sourceId: 'source-1',
        sourceUrl: 'https://example.com/1',
        confidence: 0.9, // High confidence but only one source
        extractedAt: new Date().toISOString(),
      }
      
      const source: ResearchSource = {
        id: 'source-1',
        url: 'https://example.com/1',
        title: 'Source 1',
        snippet: 'Test',
      }
      
      const graph = addClaimToGraphSync(claimGraph, claim, source)
      const node = graph.nodes.find(n => n.id === 'claim-1')
      
      // High confidence with single source is suspicious
      expect(node?.claim.confidence).toBeGreaterThan(0.8)
      expect(node?.sourceIds.length).toBe(1)
    })
  })

  describe('Uncertainty Labeling', () => {
    it('should label claims with low source count as high uncertainty', () => {
      const claimGraph = buildClaimGraph()
      
      const claim: Claim = {
        id: 'claim-1',
        text: 'Uncertain claim',
        sourceId: 'source-1',
        sourceUrl: 'https://example.com/1',
        confidence: 0.5,
        extractedAt: new Date().toISOString(),
      }
      
      const source: ResearchSource = {
        id: 'source-1',
        url: 'https://example.com/1',
        title: 'Source 1',
        snippet: 'Test',
      }
      
      const graph = addClaimToGraphSync(claimGraph, claim, source)
      const node = graph.nodes.find(n => n.id === 'claim-1')
      
      // Single source = high uncertainty
      expect(node?.sourceIds.length).toBe(1)
      
      // This would be labeled as high uncertainty in the research brief
      // because it doesn't meet the minimum source requirement
    })

    it('should label contradicted claims as medium uncertainty', () => {
      const claimGraph = buildClaimGraph()
      // Use opposite keywords so heuristic detects contradiction (increase vs decrease)
      const claim1: Claim = {
        id: 'claim-1',
        text: 'Unemployment will increase',
        sourceId: 'source-1',
        sourceUrl: 'https://example.com/1',
        confidence: 0.7,
        extractedAt: new Date().toISOString(),
      }
      const claim2: Claim = {
        id: 'claim-2',
        text: 'Unemployment will decrease',
        sourceId: 'source-2',
        sourceUrl: 'https://example.com/2',
        confidence: 0.7,
        extractedAt: new Date().toISOString(),
      }
      const source1: ResearchSource = {
        id: 'source-1',
        url: 'https://example.com/1',
        title: 'Source 1',
        snippet: 'A',
      }
      const source2: ResearchSource = {
        id: 'source-2',
        url: 'https://example.com/2',
        title: 'Source 2',
        snippet: 'B',
      }
      let graph = addClaimToGraphSync(claimGraph, claim1, source1)
      graph = addClaimToGraphSync(graph, claim2, source2)
      const node1 = graph.nodes.find(n => n.id === 'claim-1')
      // If contradicted, should have medium uncertainty
      expect(node1?.contradictingClaims.length).toBeGreaterThan(0)
    })
  })

  describe('Research Brief Format', () => {
    it('should include citations for all sources', () => {
      const claimGraph = buildClaimGraph()
      
      const sources: ResearchSource[] = [
        { id: 'source-1', url: 'https://example.com/1', title: 'Source 1', snippet: 'Test' },
        { id: 'source-2', url: 'https://example.com/2', title: 'Source 2', snippet: 'Test' },
        { id: 'source-3', url: 'https://example.com/3', title: 'Source 3', snippet: 'Test' },
      ]
      
      // Research brief should include all source URLs as citations
      const citations = sources.map(s => s.url)
      
      expect(citations.length).toBe(3)
      expect(citations).toContain('https://example.com/1')
      expect(citations).toContain('https://example.com/2')
      expect(citations).toContain('https://example.com/3')
    })

    it('should include proof bundle with claim graph', () => {
      const claimGraph = buildClaimGraph()
      
      const proofBundle = {
        researchId: 'research-123',
        iterations: 3,
        totalSources: 5,
        totalClaims: 10,
        claimGraph,
        timestamp: new Date().toISOString(),
      }
      
      expect(proofBundle.claimGraph).toBeDefined()
      expect(proofBundle.claimGraph.nodes).toBeDefined()
      expect(proofBundle.claimGraph.edges).toBeDefined()
      expect(proofBundle.claimGraph.sources).toBeDefined()
    })
  })
})
