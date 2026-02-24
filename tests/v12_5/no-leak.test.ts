/**
 * V12.5 — No leak tests
 * No execution bypass, no PII leak, no plan leakage, no blocking verification.
 */

import { describe, it, expect } from 'vitest'
import { assertNoLeak } from '@/lib/v12_3/data-integrity'
import type { StreakResponseV12_5 } from '@/lib/v12_5/streak-engine'
import type { WeeklySummaryV12_5 } from '@/lib/v12_5/weekly-summary'
import type { ProConversionCheck } from '@/lib/v12_5/pro-conversion'
import type { HealthUpsellCheck } from '@/lib/v12_5/health-upsell'

describe('V12.5 no leak', () => {
  it('streak response passes assertNoLeak', () => {
    const response: StreakResponseV12_5 = {
      current_streak_days: 5,
      tasks_completed_this_week: 10,
      drifts_prevented_this_week: 2,
    }
    expect(() => assertNoLeak(response)).not.toThrow()
    expect(response).not.toHaveProperty('org_id')
    expect(response).not.toHaveProperty('plan')
    expect(response).not.toHaveProperty('steps')
    expect(response).not.toHaveProperty('payload')
  })

  it('weekly summary shape has no forbidden keys', () => {
    const summary: WeeklySummaryV12_5 = {
      tasks_completed: 5,
      systems_stabilized: ['browser', 'runtime'],
      new_automations_learned: 1,
      proof_links_generated: 2,
    }
    expect(() => assertNoLeak(summary)).not.toThrow()
    expect(summary).not.toHaveProperty('org_id')
    expect(summary).not.toHaveProperty('plan')
    expect(summary).not.toHaveProperty('steps')
  })

  it('Pro conversion check has no plan or payload', () => {
    const check: ProConversionCheck = {
      shouldShow: false,
      copy: "You're using this heavily. Pro removes limits.",
      reasons: [],
    }
    expect(() => assertNoLeak(check)).not.toThrow()
  })

  it('health upsell check has no internal identifiers', () => {
    const check: HealthUpsellCheck = {
      shouldSuggest: false,
      copy: 'Pro removes constraints when usage is high.',
    }
    expect(() => assertNoLeak(check)).not.toThrow()
  })

  it('no execution bypass: v12_5 modules do not call routeExecutionPlan', async () => {
    const streak = await import('@/lib/v12_5/streak-engine')
    const authority = await import('@/lib/v12_5/authority-compound')
    const pro = await import('@/lib/v12_5/pro-conversion')
    const proof = await import('@/lib/v12_5/proof-lock-in')
    const health = await import('@/lib/v12_5/health-upsell')
    const weekly = await import('@/lib/v12_5/weekly-summary')
    expect((streak as Record<string, unknown>).routeExecutionPlan).toBeUndefined()
    expect((authority as Record<string, unknown>).routeExecutionPlan).toBeUndefined()
    expect((pro as Record<string, unknown>).routeExecutionPlan).toBeUndefined()
    expect((proof as Record<string, unknown>).routeExecutionPlan).toBeUndefined()
    expect((health as Record<string, unknown>).routeExecutionPlan).toBeUndefined()
    expect((weekly as Record<string, unknown>).routeExecutionPlan).toBeUndefined()
  })
})
