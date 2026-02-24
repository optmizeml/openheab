/**
 * ExecutionOS V4 — Subject fragility scoring. Deterministic. No ML. Internal use only.
 */

export interface FragilityInputs {
  drift_count_30d: number
  conflict_rate: number
  approval_frequency: number
  cross_system_mismatch_frequency?: number
}

const W_DRIFT = 0.4
const W_CONFLICT = 0.3
const W_APPROVAL = 0.2
const W_MISMATCH = 0.1

/**
 * Deterministic weighted fragility score. Used internally for observer cadence and contract suggestions.
 * Never publicly exposed by default.
 */
export function computeFragilityScore(inputs: FragilityInputs): number {
  const drift = Math.min(1, inputs.drift_count_30d / 10)
  const conflict = Math.min(1, inputs.conflict_rate)
  const approval = Math.min(1, inputs.approval_frequency / 5)
  const mismatch = Math.min(1, (inputs.cross_system_mismatch_frequency ?? 0) / 5)
  return W_DRIFT * drift + W_CONFLICT * conflict + W_APPROVAL * approval + W_MISMATCH * mismatch
}

export function isLowFragility(score: number): boolean {
  return score < 0.2
}
