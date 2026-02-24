/**
 * MDCE — Exponential backoff schedule
 */

import { describe, it, expect } from 'vitest'
import { nextCheckAt, getBackoffStepMs, BACKOFF_CAP_MS, BACKOFF_STEPS_MS } from '@/lib/delegation/backoff'

describe('delegation/backoff', () => {
  it('first cycle is 30s', () => {
    const from = new Date('2025-01-01T12:00:00Z')
    const next = nextCheckAt(from, 0)
    expect(next.getTime() - from.getTime()).toBe(30 * 1000)
  })

  it('second cycle is 2m', () => {
    const from = new Date('2025-01-01T12:00:00Z')
    const next = nextCheckAt(from, 1)
    expect(next.getTime() - from.getTime()).toBe(2 * 60 * 1000)
  })

  it('third cycle is 10m', () => {
    const from = new Date('2025-01-01T12:00:00Z')
    const next = nextCheckAt(from, 2)
    expect(next.getTime() - from.getTime()).toBe(10 * 60 * 1000)
  })

  it('fourth cycle is 1h', () => {
    const from = new Date('2025-01-01T12:00:00Z')
    const next = nextCheckAt(from, 3)
    expect(next.getTime() - from.getTime()).toBe(60 * 60 * 1000)
  })

  it('fifth and later cycles cap at 6h', () => {
    const from = new Date('2025-01-01T12:00:00Z')
    const next5 = nextCheckAt(from, 4)
    const next10 = nextCheckAt(from, 9)
    expect(next5.getTime() - from.getTime()).toBe(6 * 60 * 60 * 1000)
    expect(next10.getTime() - from.getTime()).toBe(6 * 60 * 60 * 1000)
  })

  it('getBackoffStepMs returns correct ms for index', () => {
    expect(getBackoffStepMs(0)).toBe(30 * 1000)
    expect(getBackoffStepMs(1)).toBe(2 * 60 * 1000)
    expect(getBackoffStepMs(4)).toBe(6 * 60 * 60 * 1000)
    expect(getBackoffStepMs(99)).toBe(6 * 60 * 60 * 1000)
  })

  it('cap is 6 hours', () => {
    expect(BACKOFF_CAP_MS).toBe(6 * 60 * 60 * 1000)
  })

  it('steps array has 5 entries', () => {
    expect(BACKOFF_STEPS_MS).toHaveLength(5)
  })
})
