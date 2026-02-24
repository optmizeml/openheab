/**
 * Truth Layer Tests
 * 
 * Tests for PHASE 7 — TRUTH LAYER (ANTI-HALLUCINATION)
 * 
 * Tests for:
 * - Factual claim analysis
 * - Claim classification (Known, Verified, Inferred, Uncertain)
 * - Contradiction detection
 * - Truth labeling
 * - Confidence explanation
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setupCommonMocks } from '@/tests/helpers/common-mocks'

// Setup mocks BEFORE importing modules that use them
const mocks = setupCommonMocks()
const mockOpenAI = mocks.openAIMock

import {
  analyzeFactualClaims,
  checkContradictions,
  addTruthLabels,
  explainConfidence,
  shouldSearchForVerification,
  formatResponseWithTruth,
  extractClaimsForVerification,
  type TruthAnalysis,
  type ContradictionCheck,
  type FactualClaim,
} from '@/lib/executeos/truth-layer'
import { getOpenAIClient } from '@/lib/openai'

describe('Truth Layer', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // Reset mock to return valid JSON by default
    mockOpenAI.chat.completions.create.mockReset()
  })

  describe('Factual Claim Analysis', () => {
    it('should analyze factual claims in response', async () => {
      const response = 'Paris is the capital of France. The Eiffel Tower is located there.'
      
      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [{
          message: {
            content: JSON.stringify({
              claims: [
                {
                  claim: 'Paris is the capital of France',
                  type: 'known',
                  confidence: 'high',
                  reasoning: 'General knowledge',
                  needsVerification: false,
                },
                {
                  claim: 'The Eiffel Tower is located there',
                  type: 'known',
                  confidence: 'high',
                  reasoning: 'General knowledge',
                  needsVerification: false,
                },
              ],
              hasUncertainClaims: false,
              hasUnverifiedClaims: false,
              needsSearch: false,
              overallConfidence: 'high',
              summary: 'All claims are high confidence known facts',
            }),
          },
        }],
      })

      const analysis = await analyzeFactualClaims(response)

      expect(analysis.claims.length).toBeGreaterThan(0)
      expect(analysis.overallConfidence).toBe('high')
      expect(analysis.hasUncertainClaims).toBe(false)
    })

    it('should identify uncertain claims', async () => {
      const response = 'The company might be worth around $100 million, but I\'m not certain.'
      
      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [{
          message: {
            content: JSON.stringify({
              claims: [
                {
                  claim: 'The company might be worth around $100 million',
                  type: 'uncertain',
                  confidence: 'low',
                  reasoning: 'Speculative claim with uncertainty markers',
                  needsVerification: true,
                },
              ],
              hasUncertainClaims: true,
              hasUnverifiedClaims: true,
              needsSearch: true,
              overallConfidence: 'low',
              summary: 'Contains uncertain claims',
            }),
          },
        }],
      })

      const analysis = await analyzeFactualClaims(response)

      expect(analysis.hasUncertainClaims).toBe(true)
      expect(analysis.overallConfidence).toBe('low')
    })

    it('should identify inferred claims', async () => {
      const response = 'Based on the data, sales likely increased by 20% last quarter.'
      
      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [{
          message: {
            content: JSON.stringify({
              claims: [
                {
                  claim: 'Sales likely increased by 20% last quarter',
                  type: 'inferred',
                  confidence: 'medium',
                  reasoning: 'Logical inference from data',
                  needsVerification: false,
                },
              ],
              hasUncertainClaims: false,
              hasUnverifiedClaims: false,
              needsSearch: false,
              overallConfidence: 'medium',
              summary: 'Contains inferred claims',
            }),
          },
        }],
      })

      const analysis = await analyzeFactualClaims(response)

      expect(analysis.claims.some(c => c.type === 'inferred')).toBe(true)
    })
  })

  describe('Contradiction Detection', () => {
    it('should detect contradictions', async () => {
      const claims: FactualClaim[] = [
        {
          claim: 'The company was founded in 2020',
          type: 'known',
          confidence: 'high',
        },
        {
          claim: 'The company was founded in 2018',
          type: 'known',
          confidence: 'high',
        },
      ]

      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [{
          message: {
            content: JSON.stringify({
              hasContradiction: true,
              contradictions: [
                {
                  claim1: 'The company was founded in 2020',
                  claim2: 'The company was founded in 2018',
                  reason: 'Conflicting founding dates',
                },
              ],
            }),
          },
        }],
      })

      const check = await checkContradictions(claims)

      expect(check.hasContradiction).toBe(true)
      expect(check.contradictions.length).toBeGreaterThan(0)
    })

    it('should not detect contradictions when none exist', async () => {
      const claims: FactualClaim[] = [
        {
          claim: 'Paris is the capital of France',
          type: 'known',
          confidence: 'high',
        },
        {
          claim: 'London is the capital of England',
          type: 'known',
          confidence: 'high',
        },
      ]

      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [{
          message: {
            content: JSON.stringify({
              hasContradiction: false,
              contradictions: [],
            }),
          },
        }],
      })

      const check = await checkContradictions(claims)

      expect(check.hasContradiction).toBe(false)
    })
  })

  describe('Truth Labeling', () => {
    it('should add labels to uncertain claims', () => {
      const response = 'The company might be worth $100 million.'
      const analysis: TruthAnalysis = {
        claims: [
          {
            claim: 'The company might be worth $100 million',
            type: 'uncertain',
            confidence: 'low',
            needsVerification: true,
          },
        ],
        hasUncertainClaims: true,
        hasUnverifiedClaims: true,
        needsSearch: true,
        overallConfidence: 'low',
        summary: 'Contains uncertain claims',
      }

      const labeled = addTruthLabels(response, analysis)

      expect(labeled).toContain('[Uncertain]')
      expect(labeled).toContain('Note:')
    })

    it('should not add labels to high confidence known claims', () => {
      const response = 'Paris is the capital of France.'
      const analysis: TruthAnalysis = {
        claims: [
          {
            claim: 'Paris is the capital of France',
            type: 'known',
            confidence: 'high',
            needsVerification: false,
          },
        ],
        hasUncertainClaims: false,
        hasUnverifiedClaims: false,
        needsSearch: false,
        overallConfidence: 'high',
        summary: 'All claims are high confidence',
      }

      const labeled = addTruthLabels(response, analysis)

      expect(labeled).not.toContain('[Uncertain]')
      expect(labeled).not.toContain('[Low confidence]')
    })

    it('should add inference labels', () => {
      const response = 'Based on the data, sales increased by 20%.'
      const analysis: TruthAnalysis = {
        claims: [
          {
            claim: 'sales increased by 20%',
            type: 'inferred',
            confidence: 'medium',
            needsVerification: false,
          },
        ],
        hasUncertainClaims: false,
        hasUnverifiedClaims: false,
        needsSearch: false,
        overallConfidence: 'medium',
        summary: 'Contains inferred claims',
      }

      const labeled = addTruthLabels(response, analysis)

      expect(labeled).toContain('[Inferred]')
    })
  })

  describe('Confidence Explanation', () => {
    it('should explain confidence for a claim', async () => {
      const claim = 'The company might be worth $100 million'
      const analysis: TruthAnalysis = {
        claims: [
          {
            claim,
            type: 'uncertain',
            confidence: 'low',
            reasoning: 'Speculative claim',
            needsVerification: true,
          },
        ],
        hasUncertainClaims: true,
        hasUnverifiedClaims: true,
        needsSearch: true,
        overallConfidence: 'low',
        summary: 'Contains uncertain claims',
      }

      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [{
          message: {
            content: JSON.stringify({
              explanation: 'This claim has low confidence because it is speculative and unverified. It needs verification from a reliable source.',
            }),
          },
        }],
      })

      const explanation = await explainConfidence(analysis.claims[0] || { claim: '', type: 'known', confidence: 'medium' }, analysis)

      expect(explanation).toBeDefined()
      expect(explanation.length).toBeGreaterThan(0)
    })
  })

  describe('Search Verification', () => {
    it('should determine if search is needed', () => {
      const analysis: TruthAnalysis = {
        claims: [],
        hasUncertainClaims: true,
        hasUnverifiedClaims: true,
        needsSearch: true,
        overallConfidence: 'low',
        summary: 'Needs verification',
      }

      const shouldSearch = shouldSearchForVerification(analysis, 'research')

      expect(shouldSearch).toBe(true)
    })

    it('should not search for high confidence known claims', () => {
      const analysis: TruthAnalysis = {
        claims: [],
        hasUncertainClaims: false,
        hasUnverifiedClaims: false,
        needsSearch: false,
        overallConfidence: 'high',
        summary: 'All claims verified',
      }

      const shouldSearch = shouldSearchForVerification(analysis, 'general')

      expect(shouldSearch).toBe(false)
    })
  })

  describe('Response Formatting', () => {
    it('should format response with truth labels', () => {
      const response = 'The company might be worth $100 million.'
      const analysis: TruthAnalysis = {
        claims: [
          {
            claim: 'The company might be worth $100 million',
            type: 'uncertain',
            confidence: 'low',
            needsVerification: true,
          },
        ],
        hasUncertainClaims: true,
        hasUnverifiedClaims: true,
        needsSearch: true,
        overallConfidence: 'low',
        summary: 'Contains uncertain claims',
      }

      const formatted = formatResponseWithTruth(response, analysis, true)

      expect(formatted).toContain('[Uncertain]')
      expect(formatted).toContain('Note:')
    })

    it('should not format if showLabels is false', () => {
      const response = 'The company might be worth $100 million.'
      const analysis: TruthAnalysis = {
        claims: [
          {
            claim: 'The company might be worth $100 million',
            type: 'uncertain',
            confidence: 'low',
            needsVerification: true,
          },
        ],
        hasUncertainClaims: true,
        hasUnverifiedClaims: true,
        needsSearch: true,
        overallConfidence: 'low',
        summary: 'Contains uncertain claims',
      }

      const formatted = formatResponseWithTruth(response, analysis, false)

      expect(formatted).toBe(response)
    })
  })

  describe('Claim Extraction', () => {
    it('should extract claims that need verification', async () => {
      const response = 'The company might be worth $100 million, but I\'m not certain.'
      
      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [{
          message: {
            content: JSON.stringify({
              claims: [
                {
                  claim: 'The company might be worth $100 million',
                  type: 'uncertain',
                  confidence: 'low',
                  needsVerification: true,
                  requiresVerification: true,
                  reasoning: 'Speculative claim',
                },
              ],
              hasUncertainClaims: true,
              hasUnverifiedClaims: true,
              needsSearch: true,
              overallConfidence: 'low',
              summary: 'Contains uncertain claims',
            }),
          },
        }],
      })

      const claims = await extractClaimsForVerification(response)

      expect(claims.length).toBeGreaterThan(0)
      expect(claims[0].needsVerification).toBe(true)
    })
  })

  describe('Edge Cases', () => {
    it('should handle empty response', async () => {
      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [{
          message: {
            content: JSON.stringify({
              claims: [],
              hasUncertainClaims: false,
              hasUnverifiedClaims: false,
              needsSearch: false,
              overallConfidence: 'medium',
              summary: 'No claims found',
            }),
          },
        }],
      })

      const analysis = await analyzeFactualClaims('')

      expect(analysis.claims.length).toBe(0)
    })

    it('should handle analysis failure gracefully', async () => {
      mockOpenAI.chat.completions.create.mockRejectedValueOnce(new Error('API error'))

      const analysis = await analyzeFactualClaims('Some response')

      expect(analysis).toBeDefined()
      expect(analysis.claims.length).toBe(0)
      expect(analysis.overallConfidence).toBe('medium')
    })
  })
})
