/**
 * Distribution Engine Tests
 * 
 * Tests for PHASE 14 — DISTRIBUTION ENGINE
 * 
 * Tests for:
 * - Shareable outcome receipts
 * - Time saved metrics
 * - Public proof pages
 * - Referral system
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  createOutcomeReceipt,
  getPublicProofPage,
  trackProofPageShare,
  calculateTimeSavedMetrics,
  generateReferralCode,
  useReferralCode,
  getUserReferrals,
  generateShareableReceiptMessage,
  estimateTimeSaved,
  getReceipt,
} from '@/lib/executeos/distribution-engine'
import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'
import { type ExecutionPlan } from '@/lib/executeos/planner'

// Mock Supabase - create mock inside factory to avoid hoisting issues
vi.mock('@/lib/supabase/server', () => {
  const createThenableChain = () => {
    const chain: any = {
      from: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      select: vi.fn(() => chain),
      update: vi.fn(() => chain),
      delete: vi.fn(() => chain),
      eq: vi.fn(() => chain),
      neq: vi.fn(() => chain),
      gt: vi.fn(() => chain),
      gte: vi.fn(() => chain),
      lt: vi.fn(() => chain),
      lte: vi.fn(() => chain),
      like: vi.fn(() => chain),
      ilike: vi.fn(() => chain),
      is: vi.fn(() => chain),
      in: vi.fn(() => chain),
      contains: vi.fn(() => chain),
      or: vi.fn(() => chain),
      and: vi.fn(() => chain),
      order: vi.fn(() => chain),
      limit: vi.fn(() => chain),
      range: vi.fn(() => chain),
      single: vi.fn(() => Promise.resolve({ data: null, error: null })),
      maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
      then: vi.fn((resolve) => Promise.resolve({ data: [], error: null }).then(resolve)),
      catch: vi.fn((reject) => Promise.resolve({ data: [], error: null }).catch(reject)),
    }
    return chain
  }
  
  const deleteUpdateChain: any = {
    eq: vi.fn(() => deleteUpdateChain),
    neq: vi.fn(() => deleteUpdateChain),
    gt: vi.fn(() => deleteUpdateChain),
    gte: vi.fn(() => deleteUpdateChain),
    lt: vi.fn(() => deleteUpdateChain),
    lte: vi.fn(() => deleteUpdateChain),
    like: vi.fn(() => deleteUpdateChain),
    ilike: vi.fn(() => deleteUpdateChain),
    is: vi.fn(() => deleteUpdateChain),
    in: vi.fn(() => deleteUpdateChain),
    contains: vi.fn(() => deleteUpdateChain),
    or: vi.fn(() => deleteUpdateChain),
    and: vi.fn(() => deleteUpdateChain),
    then: vi.fn((resolve) => Promise.resolve({ data: null, error: null }).then(resolve)),
    catch: vi.fn((reject) => Promise.resolve({ data: null, error: null }).catch(reject)),
  }
  
  const queryChain = createThenableChain()
  queryChain.update = vi.fn(() => deleteUpdateChain)
  queryChain.delete = vi.fn(() => deleteUpdateChain)
  
  const mockSupabase: any = {
    from: vi.fn(() => queryChain),
    insert: vi.fn(() => queryChain),
    select: vi.fn(() => queryChain),
    update: vi.fn(() => deleteUpdateChain),
    delete: vi.fn(() => deleteUpdateChain),
    eq: vi.fn(() => queryChain),
    neq: vi.fn(() => queryChain),
    gt: vi.fn(() => queryChain),
    gte: vi.fn(() => queryChain),
    lt: vi.fn(() => queryChain),
    lte: vi.fn(() => queryChain),
    like: vi.fn(() => queryChain),
    ilike: vi.fn(() => queryChain),
    is: vi.fn(() => queryChain),
    in: vi.fn(() => queryChain),
    contains: vi.fn(() => queryChain),
    or: vi.fn(() => queryChain),
    and: vi.fn(() => queryChain),
    order: vi.fn(() => queryChain),
    limit: vi.fn(() => queryChain),
    range: vi.fn(() => queryChain),
    single: vi.fn(() => Promise.resolve({ data: null, error: null })),
    maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
    rpc: vi.fn(() => Promise.resolve({ data: null, error: null })),
  }
  
  queryChain.rpc = vi.fn(() => Promise.resolve({ data: null, error: null }))
  
  return {
    createClient: vi.fn(async () => mockSupabase),
  }
})

// Get the mock instance for use in tests
let mockSupabase: any
let queryChain: any

// Mock OpenAI
const mockOpenAI = {
  chat: {
    completions: {
      create: vi.fn(),
    },
  },
}

vi.mock('@/lib/openai', () => ({
  getOpenAIClient: vi.fn(() => mockOpenAI),
}))

describe('Distribution Engine', () => {
  const testUserId = 'user-123'
  const testRunId = 'run-456'
  const testReceiptId = 'receipt-123'

  beforeEach(async () => {
    vi.clearAllMocks()
    // Get the mock instance
    const { createClient } = await import('@/lib/supabase/server')
    mockSupabase = await createClient() as any
    queryChain = mockSupabase.from() // Get the query chain instance
  })

  describe('Outcome Receipts', () => {
    it('should create outcome receipt', async () => {
      queryChain.then
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)) // Receipt
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)) // Proof page

      const receipt = await createOutcomeReceipt(
        testRunId,
        testUserId,
        'Send email to clients',
        'Sent 10 emails successfully',
        10,
        30, // 30 minutes saved
        { screenshots: ['screenshot1.png'], links: ['https://example.com'] }
      )

      expect(receipt.id).toBeDefined()
      expect(receipt.task).toBe('Send email to clients')
      expect(receipt.timeSaved).toBe(30)
      expect(receipt.actionsCompleted).toBe(10)
      expect(receipt.shareableUrl).toBeDefined()
      expect(receipt.publicUrl).toBeDefined()
    })

    it('should get receipt by ID', async () => {
      queryChain.single.mockResolvedValueOnce({
        data: {
          id: testReceiptId,
          run_id: testRunId,
          user_id: testUserId,
          task: 'Test task',
          outcome: 'Completed',
          time_saved: 30,
          actions_completed: 10,
          proof_bundle: JSON.stringify({ screenshots: [] }),
          shareable_url: '/receipt/receipt-123',
          public_url: '/proof/proof-123',
          created_at: new Date().toISOString(),
        },
        error: null,
      })

      const receipt = await getReceipt(testReceiptId)

      expect(receipt).not.toBeNull()
      expect(receipt?.id).toBe(testReceiptId)
      expect(receipt?.timeSaved).toBe(30)
    })
  })

  describe('Public Proof Pages', () => {
    it('should get public proof page', async () => {
      queryChain.single.mockResolvedValueOnce({
        data: {
          id: 'proof-123',
          receipt_id: testReceiptId,
          public_slug: 'proof-123',
          title: 'Test Proof',
          description: 'Test',
          outcome: 'Completed',
          time_saved: 30,
          actions_completed: 10,
          proof_bundle: null,
          view_count: 5,
          share_count: 2,
          created_at: new Date().toISOString(),
        },
        error: null,
      })
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))

      const page = await getPublicProofPage('proof-123')

      expect(page).not.toBeNull()
      expect(page?.publicSlug).toBe('proof-123')
      expect(page?.viewCount).toBe(6) // Incremented
    })

    it('should track proof page share', async () => {
      mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null })

      await trackProofPageShare('proof-123')

      expect(mockSupabase.rpc).toHaveBeenCalledWith('increment_share_count', { page_slug: 'proof-123' })
    })
  })

  describe('Time Saved Metrics', () => {
    it('should calculate time saved metrics', async () => {
      const now = new Date()
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
      const weekAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000)
      const monthAgo = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000)

      // Reset and set up mock for this test
      queryChain.then.mockReset()
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => {
        return Promise.resolve({
          data: [
            { time_saved: 30, created_at: new Date().toISOString() },
            { time_saved: 45, created_at: new Date(weekAgo.getTime() + 24 * 60 * 60 * 1000).toISOString() },
            { time_saved: 60, created_at: new Date(monthAgo.getTime() + 24 * 60 * 60 * 1000).toISOString() },
          ],
          error: null,
        }).then(resolve)
      })

      const metrics = await calculateTimeSavedMetrics(testUserId)

      expect(metrics.totalTimeSaved).toBe(135)
      expect(metrics.tasksCompleted).toBe(3)
      expect(metrics.averageTimePerTask).toBe(45)
      expect(metrics.timeSavedToday).toBe(30)
      expect(metrics.timeSavedThisWeek).toBeGreaterThan(0)
      expect(metrics.timeSavedThisMonth).toBeGreaterThan(0)
    })

    it('should return zero metrics for user with no receipts', async () => {
      // Reset and set up mock for this test
      queryChain.then.mockReset()
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => {
        return Promise.resolve({
          data: [],
          error: null,
        }).then(resolve)
      })

      const metrics = await calculateTimeSavedMetrics(testUserId)

      expect(metrics.totalTimeSaved).toBe(0)
      expect(metrics.tasksCompleted).toBe(0)
    })
  })

  describe('Referral System', () => {
    it('should generate referral code', async () => {
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))

      const referral = await generateReferralCode(testUserId)

      expect(referral.id).toBeDefined()
      expect(referral.referralCode).toBeDefined()
      expect(referral.referralCode).toContain('REF-')
      expect(referral.status).toBe('pending')
      expect(referral.reward).toBeDefined()
    })

    it('should use referral code', async () => {
      const referralCode = 'REF-TEST123-ABC'
      const newUserId = 'user-456'

      queryChain.single.mockResolvedValueOnce({
        data: {
          id: 'ref-123',
          referrer_id: testUserId,
          referral_code: referralCode,
          status: 'pending',
          reward: JSON.stringify({ type: 'credits', amount: 100 }),
          created_at: new Date().toISOString(),
        },
        error: null,
      })
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))

      const referral = await useReferralCode(referralCode, newUserId)

      expect(referral.status).toBe('completed')
      expect(referral.referredId).toBe(newUserId)
      expect(referral.completedAt).toBeDefined()
    })

    it('should not allow self-referral', async () => {
      const referralCode = 'REF-TEST123-ABC'

      queryChain.single.mockResolvedValueOnce({
        data: {
          id: 'ref-123',
          referrer_id: testUserId,
          referral_code: referralCode,
          status: 'pending',
          reward: JSON.stringify({ type: 'credits', amount: 100 }),
          created_at: new Date().toISOString(),
        },
        error: null,
      })

      await expect(useReferralCode(referralCode, testUserId)).rejects.toThrow('Cannot use your own referral code')
    })

    it('should get user referrals', async () => {
      // Reset and set up mock for this test - order() returns chain, then resolves via then()
      queryChain.then.mockReset()
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => {
        return Promise.resolve({
          data: [
            {
              id: 'ref-123',
              referrer_id: testUserId,
              referred_id: 'user-456',
              referral_code: 'REF-TEST-ABC',
              status: 'completed',
              reward: JSON.stringify({ type: 'credits', amount: 100 }),
              created_at: new Date().toISOString(),
              completed_at: new Date().toISOString(),
            },
          ],
          error: null,
        }).then(resolve)
      })

      const referrals = await getUserReferrals(testUserId)

      expect(referrals.length).toBeGreaterThan(0)
      expect(referrals[0].referrerId).toBe(testUserId)
      expect(referrals[0].status).toBe('completed')
    })
  })

  describe('Shareable Messages', () => {
    it('should generate shareable receipt message', async () => {
      const receipt = {
        id: testReceiptId,
        runId: testRunId,
        userId: testUserId,
        task: 'Send email to clients',
        outcome: 'Sent 10 emails',
        timeSaved: 30,
        actionsCompleted: 10,
        shareableUrl: '/receipt/receipt-123',
        publicUrl: '/proof/proof-123',
        createdAt: new Date().toISOString(),
      }

      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [{
          message: {
            content: 'Just saved 30 minutes with ExecuteOS! Check out the proof: /proof/proof-123',
          },
        }],
      })

      const message = await generateShareableReceiptMessage(receipt)

      expect(message).toBeDefined()
      expect(message.length).toBeLessThan(280)
      expect(message).toContain('30 minutes')
    })
  })

  describe('Time Estimation', () => {
    it('should estimate time saved for plan', () => {
      const plan = {
        id: 'plan-123',
        steps: [
          {
            id: 'step-1',
            description: 'Step 1',
            requiredCapabilities: ['email.send'],
          },
          {
            id: 'step-2',
            description: 'Step 2',
            requiredCapabilities: ['email.send', 'browser.fillForm'],
          },
        ],
      } as unknown as ExecutionPlan

      const timeSaved = estimateTimeSaved(plan)

      expect(timeSaved).toBeGreaterThan(0)
      // Should be roughly 2 minutes per step + complexity
      expect(timeSaved).toBeGreaterThanOrEqual(4)
    })
  })
})
