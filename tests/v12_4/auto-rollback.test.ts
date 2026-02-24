/**
 * V12.4 — Auto-rollback tests
 * Anomaly persists 30 minutes → kill switch set. Never expose publicly.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  recordRollingWindow,
  getRollingSnapshot,
  runAutoRollback,
  getAnomalyStatus,
} from '@/lib/v12_4/live-anomaly-detector'
import { isV12_3KillSwitchActive, setV12_3KillSwitchOverride } from '@/lib/v12_4/feature-flags'

describe('V12.4 auto-rollback', () => {
  beforeEach(() => {
    setV12_3KillSwitchOverride(false)
  })

  it('no anomaly → no rollback', () => {
    recordRollingWindow({
      first_command_non_dead_end: 0.95,
      template_failure_rate: 0.1,
      circuit_open_rate: 0.1,
      routeExecutionPlan_throw_rate: 0,
      p95_latency_ms: 500,
    })
    const out = runAutoRollback()
    expect(out.rolledBack).toBe(false)
    expect(isV12_3KillSwitchActive()).toBe(false)
  })

  it('anomaly but not persisted 30 min → no rollback', () => {
    recordRollingWindow({
      first_command_non_dead_end: 0.8,
      template_failure_rate: 0.35,
      circuit_open_rate: 0.3,
      routeExecutionPlan_throw_rate: 0.03,
      p95_latency_ms: 4000,
    })
    const out = runAutoRollback()
    expect(out.rolledBack).toBe(false)
  })

  it('getAnomalyStatus returns rolled_back when kill switch active', () => {
    setV12_3KillSwitchOverride(true)
    expect(getAnomalyStatus()).toBe('rolled_back')
  })

  it('rollback response does not expose internal details', () => {
    const out = runAutoRollback()
    if (out.reason) {
      expect(out.reason).not.toMatch(/\borg_id\b|\bpayload\b|\bplan\b/i)
    }
  })
})
