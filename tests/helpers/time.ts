/**
 * Time Mock Helper
 * 
 * Provides fake timers and time utilities for tests
 */

import { vi, beforeEach, afterEach } from 'vitest'

/**
 * Setup fake timers for a test
 */
export function useFakeTimers() {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })
}

/**
 * Advance time by milliseconds
 */
export function advanceTime(ms: number) {
  vi.advanceTimersByTime(ms)
}

/**
 * Advance time to next tick
 */
export function advanceToNextTick() {
  vi.advanceTimersToNextTimer()
}

/**
 * Get current fake time
 */
export function getCurrentTime(): Date {
  return new Date(vi.getTimerCount())
}

/**
 * Set fake time
 */
export function setFakeTime(time: Date | number) {
  vi.setSystemTime(time)
}
