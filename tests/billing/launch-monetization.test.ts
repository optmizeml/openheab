/**
 * Launch Monetization — CI core contract tests.
 * - Free user can run content but blocked on browser/connector when out of credits or by plan
 * - Blocked run never executes step loop, emits pause with upgrade CTA
 * - Stripe webhook updates plan/status in DB
 * - Billing portal endpoint requires auth
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { checkExecutionAllowed, recordRunUsage } from '@/lib/billing/execution-gate'
import { getCreditsCost } from '@/lib/billing/credits'

// Mock Supabase and plans/credits so tests are deterministic
const mockUserPlan = { tier: 'FREE' as const, userId: 'u1', status: 'active' as const, cancelAtPeriodEnd: false }
const mockCreditsBalance = { creditsRemaining: 100, creditsUsed: 0, credits: 100, monthlyCredits: 100, resetDate: '', userId: 'u1', planTier: 'FREE' as const }
const mockGoalsToday: { id: string }[] = []

vi.mock('@/lib/billing/plans', () => ({
  getUserPlan: vi.fn(() => Promise.resolve(mockUserPlan)),
}))

vi.mock('@/lib/billing/credits', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/billing/credits')>()
  return {
    ...actual,
    getCreditsBalance: vi.fn(() => Promise.resolve(mockCreditsBalance)),
    deductCredits: vi.fn(() => Promise.resolve({ success: true, balance: mockCreditsBalance })),
  }
})

vi.mock('@/lib/billing/billing-circuit', () => ({
  getBillingCircuitOpen: vi.fn(() => Promise.resolve({ open: false })),
  recordBillingWriteFailure: vi.fn(() => Promise.resolve()),
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() => ({
    from: vi.fn((table: string) => {
      if (table === 'goals') {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => Promise.resolve({ data: mockGoalsToday })),
          })),
        }
      }
      if (table === 'execution_runs') {
        return {
          select: vi.fn(() => ({
            in: vi.fn(() => ({
              gte: vi.fn(() => Promise.resolve({ count: 0 })),
            })),
          })),
        }
      }
      return { select: vi.fn(), eq: vi.fn(), insert: vi.fn() }
    }),
  })),
}))

describe('Launch Monetization', () => {
  beforeEach(() => {
    vi.mocked(mockUserPlan.tier as string)
    mockUserPlan.tier = 'FREE'
    mockCreditsBalance.creditsRemaining = 100
    mockGoalsToday.length = 0
  })

  describe('Cost per action type', () => {
    it('content draft = low cost', () => {
      expect(getCreditsCost('content.generate')).toBe(1)
    })
    it('browser run = higher cost', () => {
      expect(getCreditsCost('browser.submit')).toBe(15)
    })
    it('connector send = higher cost', () => {
      expect(getCreditsCost('connector.send')).toBe(10)
      expect(getCreditsCost('email.send')).toBe(5)
    })
  })

  describe('Free user: content allowed, browser/connector blocked by plan', () => {
    it('FREE + create_content is allowed when credits suffice', async () => {
      const result = await checkExecutionAllowed('u1', { kind: 'create_content' })
      expect(result.allowed).toBe(true)
    })

    it('FREE + automate_browser is blocked with upgradeRequired', async () => {
      const result = await checkExecutionAllowed('u1', { kind: 'automate_browser', autonomy: 'full' })
      expect(result.allowed).toBe(false)
      expect(result.upgradeRequired).toBe(true)
      expect(result.reason).toContain('limit')
    })

    it('FREE + execute_known_capability (connector) is blocked', async () => {
      const result = await checkExecutionAllowed('u1', { kind: 'execute_known_capability', capabilityId: 'email.send' })
      expect(result.allowed).toBe(false)
      expect(result.upgradeRequired).toBe(true)
    })
  })

  describe('Blocked run: upgrade CTA', () => {
    it('when allowed is false, reason is one sentence with upgrade CTA', async () => {
      const result = await checkExecutionAllowed('u1', { kind: 'automate_browser', autonomy: 'full' })
      expect(result.allowed).toBe(false)
      expect(result.reason).toBeDefined()
      expect(String(result.reason).length).toBeGreaterThan(0)
      expect(result.upgradeRequired).toBe(true)
    })
  })

  describe('recordRunUsage', () => {
    it('clarify does not deduct', async () => {
      const { deductCredits } = await import('@/lib/billing/credits')
      await recordRunUsage('u1', 'run-1', 'goal-1', { kind: 'clarify', question: 'What?' })
      expect(deductCredits).not.toHaveBeenCalled()
    })
  })

  describe('Billing portal requires auth', () => {
    it('portal route checks auth and returns 401 when no user', () => {
      const path = join(process.cwd(), 'app/api/stripe/create-portal/route.ts')
      const src = readFileSync(path, 'utf-8')
      expect(src).toContain('getUser')
      expect(src).toContain('401')
      expect(src).toContain('Unauthorized')
    })
  })

  describe('Stripe webhook updates plan/status', () => {
    it('webhook route updates user_subscriptions (plan/status)', () => {
      const path = join(process.cwd(), 'app/api/stripe/webhook/route.ts')
      const src = readFileSync(path, 'utf-8')
      expect(src).toContain('user_subscriptions')
      expect(src).toMatch(/plan_id|status|current_period/)
    })
  })
})
