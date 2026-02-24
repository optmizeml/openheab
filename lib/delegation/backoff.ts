/**
 * MDCE — Exponential backoff for next_check_at
 * 30s → 2m → 10m → 1h → 6h (cap)
 */

const STEPS_MS = [
  30 * 1000,       // 30s
  2 * 60 * 1000,   // 2m
  10 * 60 * 1000,  // 10m
  60 * 60 * 1000,  // 1h
  6 * 60 * 60 * 1000, // 6h (cap)
]

const CAP_MS = 6 * 60 * 60 * 1000

/**
 * Get next_check_at from last check time and cycle index.
 * Cycle index is the number of times we've already done check_later (0 = first time).
 */
export function nextCheckAt(lastCheckAt: Date, cycleIndex: number): Date {
  const stepMs = STEPS_MS[Math.min(cycleIndex, STEPS_MS.length - 1)]
  const next = new Date(lastCheckAt.getTime() + Math.min(stepMs, CAP_MS))
  return next
}

/**
 * Backoff step duration in ms (for tests).
 */
export function getBackoffStepMs(cycleIndex: number): number {
  return STEPS_MS[Math.min(cycleIndex, STEPS_MS.length - 1)]
}

export { CAP_MS as BACKOFF_CAP_MS, STEPS_MS as BACKOFF_STEPS_MS }
