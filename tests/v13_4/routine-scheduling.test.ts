/**
 * V13.4 — Schedule parsing and next_run_at computation (UTC).
 */

import { describe, it, expect } from 'vitest'
import { compileRoutineCommand, computeNextRunAt } from '@/lib/v13_4/routine-compiler'

describe('V13.4 routine scheduling', () => {
  it('every morning -> DAILY@09:00', () => {
    const c = compileRoutineCommand('Every morning clean my inbox', {})
    expect(c.schedule).toBe('DAILY@09:00')
  })

  it('every friday -> WEEKLY@FRI@17:00', () => {
    const c = compileRoutineCommand('Every Friday close tickets', {})
    expect(c.schedule).toBe('WEEKLY@FRI@17:00')
  })

  it('every 2 hours -> EVERY@120m', () => {
    const c = compileRoutineCommand('Every 2 hours re-check access', {})
    expect(c.schedule).toBe('EVERY@120m')
  })

  it('next_run_at DAILY@09:00 when before 09:00 is same day 09:00', () => {
    const d = new Date('2025-02-07T06:00:00Z')
    const next = computeNextRunAt('DAILY@09:00', d)
    expect(next.getUTCHours()).toBe(9)
    expect(next.getUTCMinutes()).toBe(0)
    expect(next.getUTCDate()).toBe(7)
  })

  it('next_run_at DAILY@09:00 when after 09:00 is next day', () => {
    const d = new Date('2025-02-07T10:00:00Z')
    const next = computeNextRunAt('DAILY@09:00', d)
    expect(next.getUTCHours()).toBe(9)
    expect(next.getUTCDate()).toBe(8)
  })

  it('EVERY@120m adds 2 hours', () => {
    const d = new Date('2025-02-07T12:00:00Z')
    const next = computeNextRunAt('EVERY@120m', d)
    expect(next.getTime() - d.getTime()).toBe(120 * 60 * 1000)
  })
})
