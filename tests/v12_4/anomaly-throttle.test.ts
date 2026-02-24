/**
 * V12.4 — Anomaly throttle tests
 * Auto-throttle triggers, reduces exposure, never below 1%.
 */

import { describe, it, expect, beforeEach } from 'vitest'
import {
  recordRollingWindow,
  getRollingSnapshot,
  isAnomaly,
  runAutoThrottle,
  getAnomalyStatus,
  clearRollingWindowForTesting,
} from '@/lib/v12_4/live-anomaly-detector'
import {
  setV12_3ExposureLevel,
  getV12_3ExposureLevel,
  setV12_3KillSwitchOverride,
} from '@/lib/v12_4/feature-flags'

describe('V12.4 anomaly throttle', () => {
  beforeEach(() => {
    setV12_3KillSwitchOverride(false)
    setV12_3ExposureLevel(10)
    clearRollingWindowForTesting()
  })

  it('empty window is not anomaly', () => {
    const snap = getRollingSnapshot()
    expect(snap.in_window).toBe(false)
    expect(isAnomaly(snap)).toBe(false)
  })

  it('non_dead_end < 88% triggers anomaly', () => {
    recordRollingWindow({ first_command_non_dead_end: 0.85 })
    const snap = getRollingSnapshot()
    expect(isAnomaly(snap)).toBe(true)
  })

  it('template_failure_rate > 30% triggers anomaly', () => {
    recordRollingWindow({ template_failure_rate: 0.35 })
    expect(isAnomaly(getRollingSnapshot())).toBe(true)
  })

  it('circuit_open_rate > 25% triggers anomaly', () => {
    recordRollingWindow({ circuit_open_rate: 0.3 })
    expect(isAnomaly(getRollingSnapshot())).toBe(true)
  })

  it('throw_rate > 2% triggers anomaly', () => {
    recordRollingWindow({ routeExecutionPlan_throw_rate: 0.03 })
    expect(isAnomaly(getRollingSnapshot())).toBe(true)
  })

  it('p95_latency > 3000ms triggers anomaly', () => {
    recordRollingWindow({ p95_latency_ms: 3500 })
    expect(isAnomaly(getRollingSnapshot())).toBe(true)
  })

  it('runAutoThrottle reduces exposure by 50%, min 1%', () => {
    setV12_3ExposureLevel(10)
    recordRollingWindow({
      first_command_non_dead_end: 0.8,
      template_failure_rate: 0,
      circuit_open_rate: 0,
      routeExecutionPlan_throw_rate: 0,
      p95_latency_ms: 0,
    })
    const out = runAutoThrottle()
    expect(out.throttled).toBe(true)
    expect(getV12_3ExposureLevel()).toBe(5)
  })

  it('throttle never goes below 1%', () => {
    setV12_3ExposureLevel(2)
    recordRollingWindow({
      first_command_non_dead_end: 0.5,
      template_failure_rate: 0.4,
      circuit_open_rate: 0.3,
      routeExecutionPlan_throw_rate: 0.05,
      p95_latency_ms: 5000,
    })
    runAutoThrottle()
    expect(getV12_3ExposureLevel()).toBeGreaterThanOrEqual(1)
  })

  it('getAnomalyStatus returns ok when no anomaly', () => {
    clearRollingWindowForTesting()
    recordRollingWindow({
      first_command_non_dead_end: 0.95,
      template_failure_rate: 0.1,
      circuit_open_rate: 0.1,
      routeExecutionPlan_throw_rate: 0,
      p95_latency_ms: 500,
    })
    expect(getAnomalyStatus()).toBe('ok')
  })
})
