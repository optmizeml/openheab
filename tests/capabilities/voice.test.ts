/**
 * Phone Calling Capability Tests
 * 
 * PHASE 1A: Comprehensive tests for phone calling
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { phoneCallComplete } from '@/lib/executeos/capabilities/voice/call'
import { generateCallFallback } from '@/lib/executeos/capabilities/voice/fallback'
import { summarizeCall } from '@/lib/executeos/capabilities/voice/summarize'

describe('Phone Calling Capability', () => {
  const mockContext = {
    goalId: 'test-goal-id',
    runId: 'test-run-id',
    userId: 'test-user-id',
    stepId: 'test-step-id',
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('canExecute', () => {
    it('should allow execution when Twilio is configured', async () => {
      process.env.TWILIO_ACCOUNT_SID = 'test-sid'
      process.env.TWILIO_AUTH_TOKEN = 'test-token'
      process.env.TWILIO_PHONE_NUMBER = '+1234567890'

      const result = await phoneCallComplete.canExecute(mockContext, {
        to: '+1987654321',
        script: 'Test script',
      })

      expect(result.allowed).toBe(true)
    })

    it('should block execution when Twilio is not configured', async () => {
      delete process.env.TWILIO_ACCOUNT_SID
      delete process.env.TWILIO_AUTH_TOKEN
      delete process.env.TWILIO_PHONE_NUMBER

      const result = await phoneCallComplete.canExecute(mockContext, {
        to: '+1987654321',
        script: 'Test script',
      })

      expect(result.allowed).toBe(false)
      expect(result.reason).toContain('Twilio not configured')
    })
  })

  describe('preview', () => {
    it('should generate correct preview', async () => {
      const preview = await phoneCallComplete.preview(mockContext, {
        to: '+1987654321',
        script: 'This is a test call script',
      })

      expect(preview.title).toContain('+1987654321')
      expect(preview.recipient).toBe('+1987654321')
      expect(preview.content).toBe('This is a test call script')
      expect(preview.riskLevel).toBe('high')
      expect(preview.actionType).toBe('phone')
    })
  })

  describe('idempotency', () => {
    it('should generate consistent idempotency keys', () => {
      const input = {
        to: '+1987654321',
        script: 'Test',
      }

      const key1 = phoneCallComplete.idempotencyKey(mockContext, input)
      const key2 = phoneCallComplete.idempotencyKey(mockContext, input)

      // Keys should be the same within the same hour window
      expect(key1).toBe(key2)
      expect(key1).toContain('phone_call_+1987654321')
    })
  })

  describe('fallback', () => {
    it('should generate call script and checklist', async () => {
      const fallback = await generateCallFallback(
        mockContext,
        '+1987654321',
        'Follow up on sales inquiry',
        { leadName: 'John Doe' }
      )

      expect(fallback.script).toBeTruthy()
      expect(fallback.script.length).toBeGreaterThan(0)
      expect(fallback.checklist).toBeTruthy()
      expect(fallback.checklist.length).toBeGreaterThan(0)
      expect(fallback.phoneNumber).toBe('+1987654321')
    })
  })
})
