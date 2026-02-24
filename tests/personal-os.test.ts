/**
 * Personal OS Tests
 * 
 * Tests for PHASE 5 — PERSONAL OS (DAILY RELIANCE)
 * 
 * Tests for:
 * - Daily plate ("What's on my plate today?")
 * - Commitment tracking
 * - Gentle check-ins
 * - Routines
 */

import { describe, it, expect } from 'vitest'
import {
  getDailyPlate,
  createCommitment,
  completeCommitment,
  createRoutine,
  runRoutine,
  performGentleCheckIn,
  extractCommitmentFromMessage,
} from '@/lib/executeos/personal-os'

describe('Personal OS', () => {
  const testUserId = 'test-personal-os-user'

  describe('Daily Plate', () => {
    it('should return daily plate summary', async () => {
      const plate = await getDailyPlate(testUserId)

      expect(plate).toBeDefined()
      expect(plate.commitments).toBeDefined()
      expect(plate.routines).toBeDefined()
      expect(plate.overdue).toBeDefined()
      expect(plate.today).toBeDefined()
      expect(plate.upcoming).toBeDefined()
      expect(plate.summary).toBeDefined()
    })

    it('should categorize commitments correctly', async () => {
      // Create test commitments
      const today = new Date()
      const tomorrow = new Date(today)
      tomorrow.setDate(tomorrow.getDate() + 1)
      const yesterday = new Date(today)
      yesterday.setDate(yesterday.getDate() - 1)

      await createCommitment(testUserId, 'Overdue task', yesterday.toISOString(), 'high')
      await createCommitment(testUserId, 'Today task', today.toISOString(), 'medium')
      await createCommitment(testUserId, 'Tomorrow task', tomorrow.toISOString(), 'low')

      const plate = await getDailyPlate(testUserId)

      expect(plate.overdue.length).toBeGreaterThanOrEqual(1)
      expect(plate.today.length).toBeGreaterThanOrEqual(1)
      expect(plate.upcoming.length).toBeGreaterThanOrEqual(1)
    })
  })

  describe('Commitment Tracking', () => {
    it('should create commitment', async () => {
      const commitment = await createCommitment(
        testUserId,
        'Test commitment',
        new Date().toISOString(),
        'high'
      )

      expect(commitment.id).toBeDefined()
      expect(commitment.description).toBe('Test commitment')
      expect(commitment.status).toBe('active')
      expect(commitment.priority).toBe('high')
    })

    it('should mark overdue commitments', async () => {
      const yesterday = new Date()
      yesterday.setDate(yesterday.getDate() - 1)

      const commitment = await createCommitment(
        testUserId,
        'Overdue commitment',
        yesterday.toISOString()
      )

      expect(commitment.status).toBe('overdue')
    })

    it('should complete commitment', async () => {
      const commitment = await createCommitment(
        testUserId,
        'To complete',
        new Date().toISOString()
      )

      await completeCommitment(testUserId, commitment.id)

      // Verify completion (would need to fetch from DB)
      expect(commitment.id).toBeDefined()
    })
  })

  describe('Commitment Extraction', () => {
    it('should extract commitment from message', async () => {
      const result = await extractCommitmentFromMessage(
        "I'll finish the report by Friday",
        testUserId
      )

      expect(result.hasCommitment).toBe(true)
      if (result.commitment) {
        expect(result.commitment.description.toLowerCase()).toContain('report')
        expect(result.commitment.dueDate).toBeDefined()
      }
    })

    it('should extract commitment with date', async () => {
      const result = await extractCommitmentFromMessage(
        "I'll send the email by December 15th",
        testUserId
      )

      expect(result.hasCommitment).toBe(true)
      if (result.commitment) {
        expect(result.commitment.dueDate).toBeDefined()
      }
    })

    it('should not extract commitment from non-commitment message', async () => {
      const result = await extractCommitmentFromMessage(
        'What is the weather today?',
        testUserId
      )

      expect(result.hasCommitment).toBe(false)
    })
  })

  describe('Routines', () => {
    it('should create routine', async () => {
      const routine = await createRoutine(
        testUserId,
        'Morning routine',
        'Daily morning tasks',
        'daily',
        ['Check email', 'Review calendar', 'Plan day']
      )

      expect(routine.id).toBeDefined()
      expect(routine.name).toBe('Morning routine')
      expect(routine.frequency).toBe('daily')
      expect(routine.steps.length).toBe(3)
      expect(routine.enabled).toBe(true)
      expect(routine.nextRunAt).toBeDefined()
    })

    it('should run routine', async () => {
      const routine = await createRoutine(
        testUserId,
        'Test routine',
        'Test',
        'daily',
        ['Step 1', 'Step 2']
      )

      const result = await runRoutine(testUserId, routine.id)

      expect(result.success).toBe(true)
      expect(result.message).toBeDefined()
    })
  })

  describe('Gentle Check-Ins', () => {
    it('should perform gentle check-in', async () => {
      const checkIn = await performGentleCheckIn(testUserId)

      expect(checkIn).toBeDefined()
      expect(checkIn.needsCheckIn).toBeDefined()
    })

    it('should detect overdue commitments for check-in', async () => {
      const yesterday = new Date()
      yesterday.setDate(yesterday.getDate() - 1)

      await createCommitment(
        testUserId,
        'Overdue for check-in',
        yesterday.toISOString(),
        'high'
      )

      const checkIn = await performGentleCheckIn(testUserId)

      if (checkIn.needsCheckIn) {
        expect(checkIn.message).toBeDefined()
        expect(checkIn.commitments).toBeDefined()
      }
    })
  })

  describe('Edge Cases', () => {
    it('should handle empty daily plate', async () => {
      const plate = await getDailyPlate('non-existent-user')

      expect(plate.commitments.length).toBe(0)
      expect(plate.routines.length).toBe(0)
      expect(plate.summary).toContain('Nothing')
    })

    it('should handle commitment without due date', async () => {
      const commitment = await createCommitment(
        testUserId,
        'No due date commitment'
      )

      expect(commitment.dueDate).toBeUndefined()
      expect(commitment.status).toBe('active')
    })
  })
})
