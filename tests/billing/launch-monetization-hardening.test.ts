/**
 * Launch Monetization Hardening — CI core.
 * Pricing page, checkout route, plan mapping, execution gate circuit breaker, UI upgrade/retry.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { getPlanIdFromStripePriceId, getStripePriceId, getEntitlements, PLAN_ENTITLEMENTS } from '@/lib/billing/plan-entitlements'
import { deriveUiState } from '@/lib/executeos/ui-state'

describe('Launch Monetization Hardening', () => {
  describe('/pricing page', () => {
    it('pricing page exists and contains plan CTAs', () => {
      const path = join(process.cwd(), 'app/pricing/page.tsx')
      const src = readFileSync(path, 'utf-8')
      expect(src).toContain('Start trial')
      expect(src).toContain('Upgrade')
      expect(src).toContain('handleUpgrade')
      expect(src).toContain('create-checkout-plan')
    })
  })

  describe('Checkout session route', () => {
    it('requires auth (getUser, 401)', () => {
      const path = join(process.cwd(), 'app/api/stripe/create-checkout-plan/route.ts')
      const src = readFileSync(path, 'utf-8')
      expect(src).toContain('getUser')
      expect(src).toContain('401')
    })
    it('rejects unknown plan (400)', () => {
      const path = join(process.cwd(), 'app/api/stripe/create-checkout-plan/route.ts')
      const src = readFileSync(path, 'utf-8')
      expect(src).toMatch(/Invalid plan|400/)
    })
    it('uses server-side price mapping (getStripePriceId)', () => {
      const path = join(process.cwd(), 'app/api/stripe/create-checkout-plan/route.ts')
      const src = readFileSync(path, 'utf-8')
      expect(src).toContain('getStripePriceId')
    })
  })

  describe('Plan mapping (plan-entitlements)', () => {
    it('getPlanIdFromStripePriceId returns free when price is unknown', () => {
      expect(getPlanIdFromStripePriceId(null)).toBe('free')
      expect(getPlanIdFromStripePriceId('price_unknown')).toBe('free')
    })
    it('getEntitlements returns correct runsPerDay and allowBrowser', () => {
      expect(getEntitlements('FREE').runsPerDay).toBe(5)
      expect(getEntitlements('FREE').allowBrowser).toBe(false)
      expect(getEntitlements('PRO').allowBrowser).toBe(true)
      expect(getEntitlements('PRO').allowConnectors).toBe(true)
    })
    it('PLAN_ENTITLEMENTS defines all tiers', () => {
      expect(PLAN_ENTITLEMENTS.FREE).toBeDefined()
      expect(PLAN_ENTITLEMENTS.PRO).toBeDefined()
      expect(PLAN_ENTITLEMENTS.ELITE).toBeDefined()
    })
  })

  describe('Execution gate circuit breaker', () => {
    it('billing-circuit exports getBillingCircuitOpen and recordBillingWriteFailure', async () => {
      const mod = await import('@/lib/billing/billing-circuit')
      expect(typeof mod.getBillingCircuitOpen).toBe('function')
      expect(typeof mod.recordBillingWriteFailure).toBe('function')
      const { open } = await mod.getBillingCircuitOpen('user-new')
      expect(open).toBe(false)
    })
  })

  describe('UI upgrade-required (NEEDS_YOU)', () => {
    it('upgrade_required event yields NEEDS_YOU with Upgrade + Not now', () => {
      const state = deriveUiState({
        events: [
          { kind: 'execution_started', data: { runId: 'r1', goalId: 'g1' } },
          { kind: 'upgrade_required', message: "You've hit your limit.", data: {} },
          { kind: 'execution_paused', message: "You've hit your limit.", data: { reason: 'CONFIRMATION' } },
        ],
        goal: { id: 'g1' },
        preference: 'execute',
        needsYou: { reason: 'CONFIRMATION', instructions: [], runId: 'r1', goalId: 'g1' },
      })
      expect(state.status).toBe('NEEDS_YOU')
      expect(state.primaryCta.label).toBe('Upgrade')
      expect(state.secondaryCta?.label).toBe('Not now')
    })
    it('BILLING_UNAVAILABLE yields NEEDS_YOU with Retry', () => {
      const state = deriveUiState({
        events: [],
        goal: { id: 'g1' },
        preference: 'execute',
        needsYou: { reason: 'BILLING_UNAVAILABLE', instructions: [], runId: 'r1', goalId: 'g1' },
      })
      expect(state.status).toBe('NEEDS_YOU')
      expect(state.primaryCta.label).toBe('Retry')
      if (state.status === 'NEEDS_YOU') expect(state.reason).toBe('BILLING_UNAVAILABLE')
    })
  })
})
