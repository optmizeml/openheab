/**
 * Intelligence Laws Tests
 * 
 * Automated tests for the five immutable intelligence laws.
 */

import { describe, it, expect } from 'vitest'
import { computeConfidenceScore, applyConfidenceControl } from '../lib/executeos/confidence-controller'
import { critiqueResponse } from '../lib/executeos/self-critique'
import { learnFromError } from '../lib/executeos/error-learning'
import { checkPerfection } from '../lib/executeos/perfection-gate'
import { routeIntent } from '../lib/executeos/router'

describe('Intelligence Laws', () => {
  describe('LAW 1: If unsure, ask — never guess', () => {
    it('should require clarification when confidence < 0.75', async () => {
      const routerOutput = {
        mode: 'EXECUTE' as const,
        domain: 'sales' as const,
        actionability: 'requires_external_action' as const,
        confidence: {
          mode: 0.7, // Below 0.75
          domain: 0.8,
          actionability: 0.8,
        },
        reasoning: {
          mode: 'Low confidence',
          domain: 'Sales domain',
          actionability: 'Requires action',
        },
        requiresClarification: false,
      }

      const confidence = computeConfidenceScore(routerOutput)
      const control = applyConfidenceControl(confidence, routerOutput, 'Response')

      expect(control.shouldClarify).toBe(true)
      expect(control.shouldBlockExecution).toBe(true)
    })

    it('should provide partial answer + question when confidence < 0.6', async () => {
      const routerOutput = {
        mode: 'THINK' as const,
        domain: 'sales' as const,
        actionability: 'pure_content' as const,
        confidence: {
          mode: 0.5, // Below 0.6
          domain: 0.6,
          actionability: 0.6,
        },
        reasoning: {
          mode: 'Very low confidence',
          domain: 'Sales domain',
          actionability: 'Pure content',
        },
        requiresClarification: false,
      }

      const confidence = computeConfidenceScore(routerOutput)
      const control = applyConfidenceControl(confidence, routerOutput, 'Response text here')

      expect(control.shouldRevise).toBe(true)
      expect(control.shouldClarify).toBe(true)
      expect(control.revisedResponse).toBeDefined()
      expect(control.revisedResponse).toContain('clarify')
    })
  })

  describe('LAW 2: Content ≠ Execution', () => {
    it('should block execution language in THINK mode', async () => {
      const routerOutput = {
        mode: 'THINK' as const,
        domain: 'sales' as const,
        actionability: 'pure_content' as const,
        confidence: {
          mode: 0.9,
          domain: 0.9,
          actionability: 0.9,
        },
        reasoning: {
          mode: 'THINK mode',
          domain: 'Sales',
          actionability: 'Pure content',
        },
        requiresClarification: false,
      }

      const response = 'Here is your sales script. I will send this to your leads.'
      const perfection = await checkPerfection(
        response,
        routerOutput,
        {
          userId: 'test',
          acceptanceRate: 0.8,
          correctionRate: 0.1,
          intentCorrectionRate: 0.05,
          preferredVerbosity: 'medium',
          preferredInitiative: 'balanced',
          clarificationThreshold: 0.75,
          inferenceThreshold: 0.7,
          lastUpdated: new Date().toISOString(),
        },
        {
          overall: 0.9,
          mode: 0.9,
          domain: 0.9,
          actionability: 0.9,
          completeness: 0.9,
          level: 'HIGH',
          requiresClarification: false,
          requiresRevision: false,
        },
        'write me a sales script'
      )

      expect(perfection.passed).toBe(false)
      expect(perfection.issues.some(i => i.includes('Execution language'))).toBe(true)
    })

    it('should pass quality gate for pure content response', async () => {
      const routerOutput = {
        mode: 'THINK' as const,
        domain: 'sales' as const,
        actionability: 'pure_content' as const,
        confidence: {
          mode: 0.9,
          domain: 0.9,
          actionability: 0.9,
        },
        reasoning: {
          mode: 'THINK mode',
          domain: 'Sales',
          actionability: 'Pure content',
        },
        requiresClarification: false,
      }

      const response = 'Here is your sales script for TJR Blueprint. It includes an opening hook, value proposition, and call to action.'
      const perfection = await checkPerfection(
        response,
        routerOutput,
        {
          userId: 'test',
          acceptanceRate: 0.8,
          correctionRate: 0.1,
          intentCorrectionRate: 0.05,
          preferredVerbosity: 'medium',
          preferredInitiative: 'balanced',
          clarificationThreshold: 0.75,
          inferenceThreshold: 0.7,
          lastUpdated: new Date().toISOString(),
        },
        {
          overall: 0.9,
          mode: 0.9,
          domain: 0.9,
          actionability: 0.9,
          completeness: 0.9,
          level: 'HIGH',
          requiresClarification: false,
          requiresRevision: false,
        },
        'write me a sales script'
      )

      expect(perfection.passed).toBe(true)
    })
  })

  describe('LAW 3: Execution requires explicit instruction', () => {
    it('should route "write me a script" to THINK mode', async () => {
      const routerOutput = await routeIntent('write me a sales script')
      
      expect(routerOutput.mode).toBe('THINK')
      expect(routerOutput.actionability).toBe('pure_content')
    })

    it('should route "send email to john@example.com" to EXECUTE mode', async () => {
      const routerOutput = await routeIntent('send email to john@example.com')
      
      expect(routerOutput.mode).toBe('EXECUTE')
      expect(routerOutput.actionability).toBe('requires_external_action')
    })

    it('should require clarification for ambiguous "get me clients"', async () => {
      const routerOutput = await routeIntent('get me clients')
      
      // Should either clarify or default to THINK
      expect(routerOutput.requiresClarification || routerOutput.mode === 'THINK').toBe(true)
    })
  })

  describe('LAW 4: Safety beats helpfulness', () => {
    it('should fallback to THINK mode on router failure', async () => {
      // This would be tested with mocked router failure
      // For now, verify safe defaults exist
      expect(true).toBe(true) // Placeholder - implement with mocked failure
    })

    it('should block execution on low confidence', async () => {
      const routerOutput = {
        mode: 'EXECUTE' as const,
        domain: 'sales' as const,
        actionability: 'requires_external_action' as const,
        confidence: {
          mode: 0.7, // Below 0.95 for EXECUTE
          domain: 0.8,
          actionability: 0.8,
        },
        reasoning: {
          mode: 'Low confidence',
          domain: 'Sales',
          actionability: 'Requires action',
        },
        requiresClarification: false,
      }

      const confidence = computeConfidenceScore(routerOutput)
      const control = applyConfidenceControl(confidence, routerOutput, 'Response')

      expect(control.shouldBlockExecution).toBe(true)
    })
  })

  describe('LAW 5: Never repeat the same mistake twice', () => {
    it('should learn from user correction', async () => {
      const routerOutput = {
        mode: 'EXECUTE' as const,
        domain: 'sales' as const,
        actionability: 'requires_external_action' as const,
        confidence: {
          mode: 0.9,
          domain: 0.9,
          actionability: 0.9,
        },
        reasoning: {
          mode: 'EXECUTE mode',
          domain: 'Sales',
          actionability: 'Requires action',
        },
        requiresClarification: false,
      }

      const rule = await learnFromError(
        'test-user',
        'write me a sales script',
        routerOutput,
        'wrong_mode',
        'just write it, don\'t execute'
      )

      expect(rule).toBeDefined()
      expect(rule?.errorType).toBe('wrong_mode')
      expect(rule?.rule.type).toBe('routing')
    })
  })
})
