/**
 * Unit tests for plan caps
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { getUserPlan, canExecuteEmail, canExecuteAction, updateUserPlan } from '@/lib/executeos/plans'

// Mock Supabase with full chain support
vi.mock('@/lib/supabase/server', () => {
  const queryChain: any = {
    from: vi.fn(() => queryChain),
    insert: vi.fn(() => queryChain),
    select: vi.fn(() => queryChain),
    update: vi.fn(() => queryChain),
    upsert: vi.fn(() => queryChain),
    delete: vi.fn(() => queryChain),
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
    then: vi.fn((resolve) => Promise.resolve({ data: [], error: null }).then(resolve)),
    catch: vi.fn((reject) => Promise.resolve({ data: [], error: null }).catch(reject)),
  }
  
  const mockRpc = vi.fn(() => Promise.resolve({ data: null, error: null }))
  
  return {
    createClient: vi.fn(async () => ({
      from: vi.fn(() => queryChain),
      rpc: mockRpc,
    })),
  }
})

describe('Plan Caps', () => {
  let mockSupabase: any
  let mockRpc: any

  beforeEach(async () => {
    vi.clearAllMocks()
    // Get the mock instance
    const { createClient } = await import('@/lib/supabase/server')
    mockSupabase = await createClient() as any
    mockRpc = mockSupabase.rpc
  })

  describe('FREE plan', () => {
    it('should have caps: 10 emails, 5 execs', async () => {
      mockRpc.mockResolvedValueOnce({
        data: [
          {
            plan_tier: 'FREE',
            daily_email_cap: 10,
            daily_exec_cap: 5,
          },
        ],
        error: null,
      })

      const plan = await getUserPlan('user-123')
      expect(plan.planTier).toBe('FREE')
      expect(plan.dailyEmailCap).toBe(10)
      expect(plan.dailyExecCap).toBe(5)
    })

    it('should block email execution when cap reached', async () => {
      mockRpc
        .mockResolvedValueOnce({
          data: [
            {
              plan_tier: 'FREE',
              daily_email_cap: 10,
              daily_exec_cap: 5,
            },
          ],
          error: null,
        })
        .mockResolvedValueOnce({
          data: [
            {
              email_count: 10,
              exec_count: 0,
            },
          ],
          error: null,
        })

      const check = await canExecuteEmail('user-123')
      expect(check.allowed).toBe(false)
      expect(check.current.emailCount).toBe(10)
      expect(check.plan.dailyEmailCap).toBe(10)
      expect(check.reason).toContain('Daily email cap reached')
    })

    it('should allow email execution when under cap', async () => {
      mockSupabase.rpc
        .mockResolvedValueOnce({
          data: [
            {
              plan_tier: 'FREE',
              daily_email_cap: 10,
              daily_exec_cap: 5,
            },
          ],
          error: null,
        })
        .mockResolvedValueOnce({
          data: [
            {
              email_count: 5,
              exec_count: 0,
            },
          ],
          error: null,
        })

      const check = await canExecuteEmail('user-123')
      expect(check.allowed).toBe(true)
      expect(check.current.emailCount).toBe(5)
    })

    it('should block action execution when cap reached', async () => {
      mockSupabase.rpc
        .mockResolvedValueOnce({
          data: [
            {
              plan_tier: 'FREE',
              daily_email_cap: 10,
              daily_exec_cap: 5,
            },
          ],
          error: null,
        })
        .mockResolvedValueOnce({
          data: [
            {
              email_count: 0,
              exec_count: 5,
            },
          ],
          error: null,
        })

      const check = await canExecuteAction('user-123')
      expect(check.allowed).toBe(false)
      expect(check.current.execCount).toBe(5)
      expect(check.plan.dailyExecCap).toBe(5)
    })
  })

  describe('PRO plan', () => {
    it('should have caps: 100 emails, 50 execs', async () => {
      mockSupabase.rpc.mockResolvedValue({
        data: [
          {
            plan_tier: 'PRO',
            daily_email_cap: 100,
            daily_exec_cap: 50,
          },
        ],
        error: null,
      })

      const plan = await getUserPlan('user-123')
      expect(plan.planTier).toBe('PRO')
      expect(plan.dailyEmailCap).toBe(100)
      expect(plan.dailyExecCap).toBe(50)
    })

    it('should allow execution up to cap', async () => {
      mockSupabase.rpc
        .mockResolvedValueOnce({
          data: [
            {
              plan_tier: 'PRO',
              daily_email_cap: 100,
              daily_exec_cap: 50,
            },
          ],
          error: null,
        })
        .mockResolvedValueOnce({
          data: [
            {
              email_count: 99,
              exec_count: 0,
            },
          ],
          error: null,
        })

      const check = await canExecuteEmail('user-123')
      expect(check.allowed).toBe(true)
    })
  })

  describe('ELITE plan', () => {
    it('should have caps: 1000 emails, 500 execs', async () => {
      mockSupabase.rpc.mockResolvedValue({
        data: [
          {
            plan_tier: 'ELITE',
            daily_email_cap: 1000,
            daily_exec_cap: 500,
          },
        ],
        error: null,
      })

      const plan = await getUserPlan('user-123')
      expect(plan.planTier).toBe('ELITE')
      expect(plan.dailyEmailCap).toBe(1000)
      expect(plan.dailyExecCap).toBe(500)
    })
  })
})
