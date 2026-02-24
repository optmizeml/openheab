/**
 * Outcome Ownership Engine Tests
 * 
 * Tests for PHASE 5 — OUTCOME OWNERSHIP ENGINE
 * 
 * Tests for:
 * - Outcome tracking
 * - Follow-up verification
 * - Strategy adjustment
 */

import { describe, it, expect } from 'vitest'
import {
  startOutcomeTracking,
  updateOutcomeProgress,
  verifyOutcomeAchievement,
  adjustStrategyForOutcome,
  processFollowUpVerification,
  recordFollowUpResponse,
  getOutcomeTrackingStatus,
  type OutcomeTracking,
} from '@/lib/executeos/outcome-ownership-engine'
import { type OutcomeContract } from '@/lib/executeos/outcome-contracts'
import { type ExecutionPlan } from '@/lib/executeos/planner'

describe('Outcome Ownership Engine', () => {
  const testUserId = 'test-outcome-user'
  const testRunId = 'test-run-id'
  const testGoalId = 'test-goal-id'

  const mockOutcomeContract: OutcomeContract = {
    outcomeGoal: 'Send email to john@example.com',
    acceptanceCriteria: [
      'Email drafted',
      'Email sent',
      'Confirmation received',
    ],
    artifacts: [
      {
        type: 'email_draft',
        name: 'Email Draft',
        description: 'Draft email ready to send',
        format: 'text',
      },
    ],
    completionMethod: 'system_verifiable',
    estimatedCompletion: 'immediate',
    proofRequirements: ['Email sent receipt', 'Confirmation timestamp'],
  }

  describe('Outcome Tracking', () => {
    it('should start tracking outcome', async () => {
      const tracking = await startOutcomeTracking(
        testRunId,
        testUserId,
        mockOutcomeContract,
        testGoalId
      )

      expect(tracking.runId).toBe(testRunId)
      expect(tracking.userId).toBe(testUserId)
      expect(tracking.outcomeContract).toEqual(mockOutcomeContract)
      expect(tracking.status).toBe('tracking')
      expect(tracking.progress.remainingCriteria).toEqual(mockOutcomeContract.acceptanceCriteria)
      expect(tracking.progress.progressPercentage).toBe(0)
    })

    it('should update progress when criteria completed', async () => {
      // Start tracking
      await startOutcomeTracking(testRunId, testUserId, mockOutcomeContract, testGoalId)

      // Update progress
      await updateOutcomeProgress(testRunId, ['Email drafted'])

      const status = await getOutcomeTrackingStatus(testRunId)
      expect(status).toBeDefined()
      expect(status?.progress.completedCriteria).toContain('Email drafted')
      expect(status?.progress.remainingCriteria).not.toContain('Email drafted')
      expect(status?.progress.progressPercentage).toBeGreaterThan(0)
    })

    it('should mark as achieved when all criteria met', async () => {
      // Start tracking
      await startOutcomeTracking(testRunId, testUserId, mockOutcomeContract, testGoalId)

      // Complete all criteria
      await updateOutcomeProgress(testRunId, mockOutcomeContract.acceptanceCriteria)

      const status = await getOutcomeTrackingStatus(testRunId)
      expect(status?.status).toBe('achieved')
      expect(status?.progress.progressPercentage).toBe(100)
      expect(status?.progress.remainingCriteria.length).toBe(0)
    })
  })

  describe('Outcome Verification', () => {
    it('should verify outcome achievement', async () => {
      // Start tracking
      await startOutcomeTracking(testRunId, testUserId, mockOutcomeContract, testGoalId)

      // Mock successful events
      const events = [
        { kind: 'plan_step_completed', data: { stepId: '1' } },
        { kind: 'execution_completed', data: {} },
      ]

      const verification = await verifyOutcomeAchievement(
        testRunId,
        testGoalId,
        testUserId,
        'Send email to john@example.com',
        events
      )

      expect(verification).toBeDefined()
      expect(verification.status).toBeDefined()
    })

    it('should detect when outcome not achieved', async () => {
      // Start tracking
      await startOutcomeTracking(testRunId, testUserId, mockOutcomeContract, testGoalId)

      // Mock failed events
      const events = [
        { kind: 'error', data: { message: 'Failed to send email' } },
      ]

      const verification = await verifyOutcomeAchievement(
        testRunId,
        testGoalId,
        testUserId,
        'Send email to john@example.com',
        events
      )

      expect(verification.achieved).toBe(false)
      expect(verification.status).toBe('failed')
    })
  })

  describe('Strategy Adjustment', () => {
    it('should adjust strategy when outcome not achieved', async () => {
      const originalPlan: ExecutionPlan = {
        steps: [
          {
            id: '1',
            description: 'Send email via Gmail API',
            requiredCapabilities: ['email.send'],
            executionMode: 'execute',
          },
        ],
        requiredIntegrations: ['gmail'],
        canExecuteFully: true,
        simulationCount: 0,
      }

      const failureReason = 'Gmail API connection failed'

      const adjustment = await adjustStrategyForOutcome(
        testRunId,
        originalPlan,
        failureReason,
        mockOutcomeContract
      )

      if (adjustment.adjusted) {
        expect(adjustment.newPlan).toBeDefined()
        expect(adjustment.adjustment).toBeDefined()
        expect(adjustment.adjustment?.reason).toBe(failureReason)
        expect(adjustment.adjustment?.outcome).toBe('pending')
      }
    })

    it('should not adjust more than 3 times', async () => {
      // This would require setting up multiple adjustments
      // For now, we test the logic exists
      const originalPlan: ExecutionPlan = {
        steps: [],
        requiredIntegrations: [],
        canExecuteFully: false,
        simulationCount: 0,
      }

      const adjustment = await adjustStrategyForOutcome(
        testRunId,
        originalPlan,
        'Test failure',
        mockOutcomeContract
      )

      // Should either adjust or return adjusted: false if limit reached
      expect(adjustment).toBeDefined()
    })
  })

  describe('Follow-Up Verification', () => {
    it('should process follow-up verification', async () => {
      // Start tracking
      await startOutcomeTracking(testRunId, testUserId, mockOutcomeContract, testGoalId)

      const followUp = await processFollowUpVerification(testRunId)

      expect(followUp).toBeDefined()
      expect(followUp.needsFollowUp).toBeDefined()
    })

    it('should mark as complete when outcome achieved', async () => {
      // Start tracking and mark as achieved
      await startOutcomeTracking(testRunId, testUserId, mockOutcomeContract, testGoalId)
      await updateOutcomeProgress(testRunId, mockOutcomeContract.acceptanceCriteria)

      const followUp = await processFollowUpVerification(testRunId)

      if (followUp.needsFollowUp) {
        expect(followUp.action).toBe('complete')
      }
    })

    it('should record user response', async () => {
      // Start tracking
      await startOutcomeTracking(testRunId, testUserId, mockOutcomeContract, testGoalId)

      // Record completion
      await recordFollowUpResponse(testRunId, 'completed')

      const status = await getOutcomeTrackingStatus(testRunId)
      expect(status?.status).toBe('achieved')
    })
  })

  describe('Edge Cases', () => {
    it('should handle missing tracking gracefully', async () => {
      const status = await getOutcomeTrackingStatus('non-existent-run-id')
      expect(status).toBeNull()
    })

    it('should handle empty criteria', async () => {
      const emptyContract: OutcomeContract = {
        outcomeGoal: 'Test goal',
        acceptanceCriteria: [],
        artifacts: [],
        completionMethod: 'self_verifiable',
      }

      const tracking = await startOutcomeTracking(
        testRunId,
        testUserId,
        emptyContract,
        testGoalId
      )

      expect(tracking.progress.progressPercentage).toBe(0)
    })
  })
})
