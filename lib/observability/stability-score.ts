/**
 * ExecutionOS v2.3 — Public stability signals. Deterministic formula only.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

const RELIANCE_WEIGHT: Record<string, number> = { verify: 0.25, consistent: 0.5, reliable: 0.8, trusted: 1 }
const DRIFT_PENALTY: Record<string, number> = { aligned: 0, lagging: 0.2, diverged: 0.5 }

/**
 * Stability score 0-1 from reliance_level, causal_depth, drift. Deterministic.
 */
export function computeStabilityScore(
  relianceLevel: string,
  causalDepth: number,
  driftStatus: string
): number {
  const r = RELIANCE_WEIGHT[relianceLevel] ?? 0.25
  const depthFactor = Math.min(1, causalDepth / 10) * 0.2
  const penalty = DRIFT_PENALTY[driftStatus] ?? 0
  return Math.max(0, Math.min(1, r + depthFactor - penalty))
}

/**
 * Policy stability: 1 if policy is proceed, 0.5 if wait/record_only, 0 if reconcile/ignore.
 */
export function computePolicyStability(policy: string): number {
  const v: Record<string, number> = { proceed: 1, wait: 0.5, record_only: 0.5, reconcile: 0, ignore: 0 }
  return v[policy] ?? 0
}

/**
 * Drift rate for subject (drift events in last 30d / 30). Requires usage data or drift_events count.
 */
export function computeDriftRate(driftEventsLast30d: number): number {
  return Math.min(1, driftEventsLast30d / 30)
}

export function getStabilitySignals(
  relianceLevel: string,
  causalDepth: number,
  driftStatus: string,
  policy: string,
  driftEventsLast30d: number = 0
): { stability_score: number; policy_stability: number; drift_rate: number } {
  return {
    stability_score: computeStabilityScore(relianceLevel, causalDepth, driftStatus),
    policy_stability: computePolicyStability(policy),
    drift_rate: computeDriftRate(driftEventsLast30d),
  }
}
