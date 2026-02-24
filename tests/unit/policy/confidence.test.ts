import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ConfidenceCalculator } from '@/lib/policy/confidence'
import type { ActionContext } from '@/lib/policy/engine'

// Mock Supabase
const mockSupabase: any = {
  from: vi.fn(() => mockSupabase),
  select: vi.fn(() => mockSupabase),
  eq: vi.fn(() => mockSupabase),
  ilike: vi.fn(() => mockSupabase),
  order: vi.fn(() => mockSupabase),
  limit: vi.fn(() => mockSupabase),
}

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: (): any => mockSupabase,
}))

describe('Confidence Calculator', () => {
  let calculator: ConfidenceCalculator

  beforeEach(() => {
    vi.clearAllMocks()
    calculator = new ConfidenceCalculator('user-123')
  })

  describe('calculateConfidence', () => {
    it('should return base confidence for safe actions', async () => {
      mockSupabase.limit.mockResolvedValueOnce({ data: [] })

      const context: ActionContext = {
        actionType: 'email_reply',
        agentName: 'InboxAgent',
        content: 'thanks',
      }

      const decision = {
        riskLevel: 'safe' as const,
        executionMode: 'auto' as const,
        explanation: 'Safe action',
        requiresApproval: false,
        riskReasonCode: null,
      }

      const result = await calculator.calculateConfidence(context, decision)

      expect(result.score).toBeGreaterThanOrEqual(0.7)
      expect(result.reason).toBeDefined()
    })

    it('should return lower confidence for sensitive actions', async () => {
      mockSupabase.limit.mockResolvedValueOnce({ data: [] })

      const context: ActionContext = {
        actionType: 'email_reply',
        agentName: 'InboxAgent',
        content: 'legal contract',
      }

      const decision = {
        riskLevel: 'sensitive' as const,
        executionMode: 'needs_approval' as const,
        explanation: 'Sensitive action',
        requiresApproval: true,
        riskReasonCode: 'LEGAL' as const,
      }

      const result = await calculator.calculateConfidence(context, decision)

      expect(result.score).toBeLessThan(0.7)
      expect(result.reason).toContain('sensitive')
    })

    it('should adjust confidence based on past feedback', async () => {
      // Mock past actions with high approval rate
      mockSupabase.limit.mockResolvedValueOnce({
        data: [
          { status: 'completed', overridden: false },
          { status: 'completed', overridden: false },
          { status: 'completed', overridden: false },
        ],
      })

      const context: ActionContext = {
        actionType: 'email_reply',
        agentName: 'InboxAgent',
        content: 'thanks',
      }

      const decision = {
        riskLevel: 'safe' as const,
        executionMode: 'auto' as const,
        explanation: 'Safe action',
        requiresApproval: false,
        riskReasonCode: null,
      }

      const result = await calculator.calculateConfidence(context, decision)

      // Should have higher confidence due to past approvals
      expect(result.score).toBeGreaterThan(0.7)
    })
  })
})
