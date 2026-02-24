/**
 * V12.4 — Rollout gating tests
 * Stable hashing, exposure percent, kill switch override. routeExecutionPlan untouched.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  getOrgBucket,
  getV12_3ExposureLevel,
  setV12_3ExposureLevel,
  resetV12_3ExposureToEnv,
  isUserInV12_3,
  isV12_3KillSwitchActive,
  setV12_3KillSwitchOverride,
} from '@/lib/v12_4/feature-flags'

describe('V12.4 rollout gating', () => {
  const origEnv = process.env.V12_3_EXPOSURE_PERCENT
  const origKill = process.env.V12_3_GLOBAL_KILL_SWITCH

  afterEach(() => {
    setV12_3KillSwitchOverride(null)
    resetV12_3ExposureToEnv()
    process.env.V12_3_EXPOSURE_PERCENT = origEnv
    process.env.V12_3_GLOBAL_KILL_SWITCH = origKill
  })

  beforeEach(() => {
    delete process.env.V12_3_EXPOSURE_PERCENT
    delete process.env.V12_3_GLOBAL_KILL_SWITCH
    setV12_3KillSwitchOverride(null)
    resetV12_3ExposureToEnv()
  })

  it('getOrgBucket is stable for same orgId', () => {
    const a = getOrgBucket('org-a')
    const b = getOrgBucket('org-a')
    expect(a).toBe(b)
    expect(a).toBeGreaterThanOrEqual(0)
    expect(a).toBeLessThan(100)
  })

  it('getOrgBucket is in 0-99', () => {
    for (let i = 0; i < 50; i++) {
      const b = getOrgBucket(`org-${i}`)
      expect(b).toBeGreaterThanOrEqual(0)
      expect(b).toBeLessThan(100)
    }
  })

  it('default exposure is 5 when env unset', () => {
    expect(getV12_3ExposureLevel()).toBe(5)
  })

  it('exposure from env when set', () => {
    process.env.V12_3_EXPOSURE_PERCENT = '20'
    resetV12_3ExposureToEnv()
    expect(getV12_3ExposureLevel()).toBe(20)
  })

  it('setV12_3ExposureLevel clamps 0-100', () => {
    setV12_3ExposureLevel(50)
    expect(getV12_3ExposureLevel()).toBe(50)
    setV12_3ExposureLevel(150)
    expect(getV12_3ExposureLevel()).toBe(100)
    setV12_3ExposureLevel(-1)
    expect(getV12_3ExposureLevel()).toBe(0)
  })

  it('isUserInV12_3: bucket < level → true', () => {
    setV12_3ExposureLevel(100)
    expect(isUserInV12_3('any-org')).toBe(true)
    setV12_3ExposureLevel(1)
    const bucket = getOrgBucket('test-org')
    setV12_3ExposureLevel(bucket + 1)
    expect(isUserInV12_3('test-org')).toBe(true)
  })

  it('isUserInV12_3: bucket >= level → false', () => {
    setV12_3ExposureLevel(0)
    expect(isUserInV12_3('any-org')).toBe(false)
    setV12_3ExposureLevel(1)
    const bucket = getOrgBucket('test-org')
    if (bucket >= 1) expect(isUserInV12_3('test-org')).toBe(false)
  })

  it('kill switch overrides: when on, isUserInV12_3 is false for all', () => {
    setV12_3ExposureLevel(100)
    expect(isUserInV12_3('org')).toBe(true)
    setV12_3KillSwitchOverride(true)
    expect(isV12_3KillSwitchActive()).toBe(true)
    expect(isUserInV12_3('org')).toBe(false)
  })

  it('kill switch off: exposure percent applies again', () => {
    setV12_3KillSwitchOverride(false)
    setV12_3ExposureLevel(100)
    expect(isUserInV12_3('org')).toBe(true)
  })

  it('routeExecutionPlan is not imported or called in this module', async () => {
    const mod = await import('@/lib/v12_4/feature-flags')
    expect((mod as Record<string, unknown>).routeExecutionPlan).toBeUndefined()
  })
})
