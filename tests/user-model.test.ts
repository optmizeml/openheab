/**
 * Adaptive User Model Tests
 * 
 * Tests for PHASE 2 — ADAPTIVE USER MODEL
 * 
 * Tests for:
 * - User capability model tracking
 * - Adaptive behavior derivation
 * - Explanation adaptation
 * - Clarification adaptation
 * - Execution aggressiveness
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import {
  getUserModel,
  updateUserModel,
  deriveAdaptiveBehavior,
  applyAdaptiveBehavior,
  adaptExplanation,
  adaptClarification,
  type UserCapabilityModel,
  type AdaptiveBehavior,
} from '@/lib/executeos/user-model'
import { type RouterOutput } from '@/lib/executeos/router'

describe('Adaptive User Model', () => {
  const testUserId = 'test-user-model'

  describe('User Model Tracking', () => {
    it('should return default model for new user', async () => {
      const model = await getUserModel(testUserId)

      expect(model.userId).toBe(testUserId)
      expect(model.verbosityPreference).toBe('medium')
      expect(model.riskTolerance).toBe('medium')
      expect(model.correctionFrequency).toBe(0.1)
      expect(model.decisiveness).toBe('medium')
      expect(model.verbosityConfidence).toBeLessThan(0.5) // Low confidence initially
    })

    it('should update correction frequency on correction event', async () => {
      // Initial model
      const initialModel = await getUserModel(testUserId)
      const initialFreq = initialModel.correctionFrequency

      // Simulate correction
      await updateUserModel(testUserId, {
        type: 'correction',
        value: 10, // 10 seconds delay
      })

      // Get updated model
      const updatedModel = await getUserModel(testUserId)

      expect(updatedModel.correctionFrequency).toBeGreaterThan(initialFreq)
      expect(updatedModel.interactionCount).toBeGreaterThan(initialModel.interactionCount)
    })

    it('should update decisiveness based on response time', async () => {
      const initialModel = await getUserModel(testUserId)

      // Fast response (high decisiveness)
      await updateUserModel(testUserId, {
        type: 'response_time',
        value: 3, // 3 seconds
      })

      const updatedModel = await getUserModel(testUserId)
      expect(updatedModel.averageResponseTime).toBeDefined()
      expect(updatedModel.averageResponseTime!).toBeLessThan(10)
    })

    it('should update risk tolerance on execution approval', async () => {
      const initialModel = await getUserModel(testUserId)

      // User approved high-risk action
      await updateUserModel(testUserId, {
        type: 'execution_approval',
        metadata: { riskLevel: 'high' },
      })

      const updatedModel = await getUserModel(testUserId)
      // Risk tolerance should increase or stay high
      if (initialModel.riskTolerance === 'low') {
        expect(['medium', 'high']).toContain(updatedModel.riskTolerance)
      }
    })
  })

  describe('Adaptive Behavior Derivation', () => {
    it('should derive conservative behavior for low risk tolerance', () => {
      const model: UserCapabilityModel = {
        userId: testUserId,
        verbosityPreference: 'medium',
        verbosityConfidence: 0.8,
        riskTolerance: 'low',
        riskToleranceConfidence: 0.9,
        correctionFrequency: 0.1,
        correctionFrequencyConfidence: 0.7,
        decisiveness: 'medium',
        decisivenessConfidence: 0.6,
        interactionCount: 10,
        lastUpdated: new Date().toISOString(),
      }

      const behavior = deriveAdaptiveBehavior(model)

      expect(behavior.executionAggressiveness).toBe('conservative')
      expect(behavior.autoApprovalThreshold).toBeGreaterThanOrEqual(0.95)
    })

    it('should derive aggressive behavior for high risk tolerance', () => {
      const model: UserCapabilityModel = {
        userId: testUserId,
        verbosityPreference: 'medium',
        verbosityConfidence: 0.8,
        riskTolerance: 'high',
        riskToleranceConfidence: 0.9,
        correctionFrequency: 0.1,
        correctionFrequencyConfidence: 0.7,
        decisiveness: 'medium',
        decisivenessConfidence: 0.6,
        interactionCount: 10,
        lastUpdated: new Date().toISOString(),
      }

      const behavior = deriveAdaptiveBehavior(model)

      expect(behavior.executionAggressiveness).toBe('aggressive')
      expect(behavior.autoApprovalThreshold).toBeLessThanOrEqual(0.75)
    })

    it('should derive high clarification frequency for high correction frequency', () => {
      const model: UserCapabilityModel = {
        userId: testUserId,
        verbosityPreference: 'medium',
        verbosityConfidence: 0.8,
        riskTolerance: 'medium',
        riskToleranceConfidence: 0.7,
        correctionFrequency: 0.4, // High correction frequency
        correctionFrequencyConfidence: 0.9,
        decisiveness: 'medium',
        decisivenessConfidence: 0.6,
        interactionCount: 20,
        lastUpdated: new Date().toISOString(),
      }

      const behavior = deriveAdaptiveBehavior(model)

      expect(behavior.clarificationFrequency).toBe('high')
      expect(behavior.clarificationDepth).toBe('deep')
    })

    it('should derive proactive behavior for high decisiveness', () => {
      const model: UserCapabilityModel = {
        userId: testUserId,
        verbosityPreference: 'medium',
        verbosityConfidence: 0.8,
        riskTolerance: 'medium',
        riskToleranceConfidence: 0.7,
        correctionFrequency: 0.1,
        correctionFrequencyConfidence: 0.7,
        decisiveness: 'high',
        decisivenessConfidence: 0.9,
        averageResponseTime: 3, // Fast responses
        interactionCount: 15,
        lastUpdated: new Date().toISOString(),
      }

      const behavior = deriveAdaptiveBehavior(model)

      expect(behavior.initiativeLevel).toBe('proactive')
      expect(behavior.suggestionFrequency).toBe('high')
    })

    it('should adapt behavior based on context risk level', () => {
      const model: UserCapabilityModel = {
        userId: testUserId,
        verbosityPreference: 'medium',
        verbosityConfidence: 0.8,
        riskTolerance: 'high',
        riskToleranceConfidence: 0.9,
        correctionFrequency: 0.1,
        correctionFrequencyConfidence: 0.7,
        decisiveness: 'medium',
        decisivenessConfidence: 0.6,
        interactionCount: 10,
        lastUpdated: new Date().toISOString(),
      }

      // High risk tolerance user, but high-risk action
      const behavior = deriveAdaptiveBehavior(model, { riskLevel: 'high' })

      // Should still be balanced for high-risk actions
      expect(behavior.executionAggressiveness).toBe('balanced')
      expect(behavior.autoApprovalThreshold).toBeGreaterThanOrEqual(0.9)
    })
  })

  describe('Explanation Adaptation', () => {
    it('should shorten explanation for low verbosity preference', () => {
      const behavior: AdaptiveBehavior = {
        explanationLength: 'short',
        explanationDetail: 'minimal',
        clarificationFrequency: 'medium',
        clarificationDepth: 'moderate',
        executionAggressiveness: 'balanced',
        autoApprovalThreshold: 0.85,
        initiativeLevel: 'balanced',
        suggestionFrequency: 'medium',
      }

      const longExplanation = 'This is a very detailed explanation with multiple sentences. It covers various aspects of the topic. Here is more information that might be helpful. And even more details to ensure completeness.'

      const adapted = adaptExplanation(longExplanation, behavior)

      expect(adapted.length).toBeLessThan(longExplanation.length)
      expect(adapted.split(/[.!?]+/).length).toBeLessThanOrEqual(2)
    })

    it('should expand explanation for high verbosity preference', () => {
      const behavior: AdaptiveBehavior = {
        explanationLength: 'long',
        explanationDetail: 'comprehensive',
        clarificationFrequency: 'medium',
        clarificationDepth: 'moderate',
        executionAggressiveness: 'balanced',
        autoApprovalThreshold: 0.85,
        initiativeLevel: 'balanced',
        suggestionFrequency: 'medium',
      }

      const baseExplanation = 'This is a basic explanation.'

      const adapted = adaptExplanation(baseExplanation, behavior)

      expect(adapted.length).toBeGreaterThanOrEqual(baseExplanation.length)
      expect(adapted.toLowerCase()).toContain('detail')
    })
  })

  describe('Clarification Adaptation', () => {
    it('should keep clarification simple for surface depth', () => {
      const behavior: AdaptiveBehavior = {
        explanationLength: 'medium',
        explanationDetail: 'moderate',
        clarificationFrequency: 'low',
        clarificationDepth: 'surface',
        executionAggressiveness: 'balanced',
        autoApprovalThreshold: 0.85,
        initiativeLevel: 'balanced',
        suggestionFrequency: 'medium',
      }

      const baseQuestion = 'What would you like me to do?'

      const adapted = adaptClarification(baseQuestion, behavior)

      expect(adapted).toBe(baseQuestion) // Should remain unchanged
    })

    it('should expand clarification for deep depth', () => {
      const behavior: AdaptiveBehavior = {
        explanationLength: 'medium',
        explanationDetail: 'moderate',
        clarificationFrequency: 'high',
        clarificationDepth: 'deep',
        executionAggressiveness: 'balanced',
        autoApprovalThreshold: 0.85,
        initiativeLevel: 'balanced',
        suggestionFrequency: 'medium',
      }

      const baseQuestion = 'What would you like me to do?'

      const adapted = adaptClarification(baseQuestion, behavior)

      expect(adapted.length).toBeGreaterThan(baseQuestion.length)
      expect(adapted.toLowerCase()).toContain('detail')
    })
  })

  describe('Router Output Adaptation', () => {
    it('should adjust clarification threshold based on clarification frequency', () => {
      const routerOutput: RouterOutput = {
        mode: 'EXECUTE',
        domain: 'admin',
        actionability: 'requires_external_action',
        confidence: {
          mode: 0.7,
          domain: 0.7,
          actionability: 0.7,
        },
        reasoning: {
          mode: 'test',
          domain: 'test',
          actionability: 'test',
        },
        requiresClarification: false,
      }

      const behavior: AdaptiveBehavior = {
        explanationLength: 'medium',
        explanationDetail: 'moderate',
        clarificationFrequency: 'high',
        clarificationDepth: 'deep',
        executionAggressiveness: 'balanced',
        autoApprovalThreshold: 0.85,
        initiativeLevel: 'balanced',
        suggestionFrequency: 'medium',
      }

      const adapted = applyAdaptiveBehavior(routerOutput, behavior)

      // High clarification frequency should lower threshold (ask more)
      expect(adapted.confidence.mode).toBeLessThan(routerOutput.confidence.mode)
      expect(adapted.requiresClarification).toBe(true)
    })

    it('should raise clarification threshold for low clarification frequency', () => {
      const routerOutput: RouterOutput = {
        mode: 'EXECUTE',
        domain: 'admin',
        actionability: 'requires_external_action',
        confidence: {
          mode: 0.7,
          domain: 0.7,
          actionability: 0.7,
        },
        reasoning: {
          mode: 'test',
          domain: 'test',
          actionability: 'test',
        },
        requiresClarification: false,
      }

      const behavior: AdaptiveBehavior = {
        explanationLength: 'medium',
        explanationDetail: 'moderate',
        clarificationFrequency: 'low',
        clarificationDepth: 'surface',
        executionAggressiveness: 'balanced',
        autoApprovalThreshold: 0.85,
        initiativeLevel: 'balanced',
        suggestionFrequency: 'medium',
      }

      const adapted = applyAdaptiveBehavior(routerOutput, behavior)

      // Low clarification frequency should raise threshold (ask less)
      expect(adapted.confidence.mode).toBeGreaterThanOrEqual(routerOutput.confidence.mode)
    })
  })

  describe('Edge Cases', () => {
    it('should handle missing user model gracefully', async () => {
      const behavior = deriveAdaptiveBehavior({
        userId: 'non-existent-user',
        verbosityPreference: 'medium',
        verbosityConfidence: 0.3,
        riskTolerance: 'medium',
        riskToleranceConfidence: 0.3,
        correctionFrequency: 0.1,
        correctionFrequencyConfidence: 0.3,
        decisiveness: 'medium',
        decisivenessConfidence: 0.3,
        interactionCount: 0,
        lastUpdated: new Date().toISOString(),
      })

      expect(behavior).toBeDefined()
      expect(behavior.executionAggressiveness).toBe('balanced')
    })

    it('should handle empty explanation gracefully', () => {
      const behavior: AdaptiveBehavior = {
        explanationLength: 'short',
        explanationDetail: 'minimal',
        clarificationFrequency: 'medium',
        clarificationDepth: 'moderate',
        executionAggressiveness: 'balanced',
        autoApprovalThreshold: 0.85,
        initiativeLevel: 'balanced',
        suggestionFrequency: 'medium',
      }

      const adapted = adaptExplanation('', behavior)
      expect(adapted).toBeDefined()
    })
  })
})
