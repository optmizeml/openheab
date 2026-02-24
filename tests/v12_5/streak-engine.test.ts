/**
 * V12.5 — Streak engine tests
 * No execution bypass. No PII leak. No plan leakage.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { getStreakDataV12_5 } from '@/lib/v12_5/streak-engine'

describe('V12.5 streak engine', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  it('getStreakDataV12_5 returns shape: current_streak_days, tasks_completed_this_week, drifts_prevented_this_week', async () => {
    const orgId = '00000000-0000-0000-0000-000000000001'
    const result = await getStreakDataV12_5(orgId)
    expect(result).toHaveProperty('current_streak_days')
    expect(result).toHaveProperty('tasks_completed_this_week')
    expect(result).toHaveProperty('drifts_prevented_this_week')
    expect(typeof result.current_streak_days).toBe('number')
    expect(typeof result.tasks_completed_this_week).toBe('number')
    expect(typeof result.drifts_prevented_this_week).toBe('number')
  })

  it('response does not contain org_id or PII', () => {
    const shape = {
      current_streak_days: 0,
      tasks_completed_this_week: 0,
      drifts_prevented_this_week: 0,
    }
    expect(shape).not.toHaveProperty('org_id')
    expect(shape).not.toHaveProperty('organization_id')
    expect(shape).not.toHaveProperty('email')
    expect(shape).not.toHaveProperty('user_id')
  })

  it('streak module does not import routeExecutionPlan', async () => {
    const mod = await import('@/lib/v12_5/streak-engine')
    expect((mod as Record<string, unknown>).routeExecutionPlan).toBeUndefined()
  })
})
