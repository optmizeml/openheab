/**
 * Phase 25 — Adaptive connector confidence.
 * Retry aggressiveness scales with relationship trust: higher trust => faster convergence.
 */

import type { BehaviorMode } from './behavior-modes'

/**
 * Confidence multiplier by behavior mode.
 * verify = 1x, assisted = 1.5x, passive = 2x, delegated = 3x.
 * Applied to retry backoff / interval: higher multiplier => shorter backoff (faster retries).
 */
const MULTIPLIERS: Record<BehaviorMode, number> = {
  verify: 1,
  assisted: 1.5,
  passive: 2,
  delegated: 3,
}

/**
 * Return confidence multiplier for the given mode. Default 1 for unknown.
 */
export function getConfidenceMultiplier(mode: BehaviorMode | string | undefined): number {
  if (mode && mode in MULTIPLIERS) {
    return MULTIPLIERS[mode as BehaviorMode]
  }
  return 1
}

/**
 * Given a base backoff duration in ms, return the effective backoff for the mode.
 * Higher trust => shorter backoff (divide by multiplier).
 */
export function applyConfidenceToBackoffMs(baseMs: number, mode: BehaviorMode | string | undefined): number {
  const mult = getConfidenceMultiplier(mode)
  return Math.max(100, Math.floor(baseMs / mult))
}

/**
 * Given a base retry interval in ms, return the effective interval for the mode.
 */
export function applyConfidenceToIntervalMs(baseMs: number, mode: BehaviorMode | string | undefined): number {
  return applyConfidenceToBackoffMs(baseMs, mode)
}
