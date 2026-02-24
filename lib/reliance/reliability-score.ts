/**
 * OLT — Reliability scoring. Deterministic only.
 */

export type RelianceLevel = 'verify' | 'consistent' | 'reliable' | 'trusted'

/**
 * score = confirmations / (confirmations + conflicts + 1)
 */
export function computeReliabilityScore(confirmations: number, conflicts: number): number {
  const denom = confirmations + conflicts + 1
  return Math.min(1, Math.max(0, confirmations / denom))
}

/**
 * Level mapping (deterministic):
 * score < 0.6 → verify
 * score ≥ 0.6 and confirmations ≥ 5 → consistent
 * score ≥ 0.85 and confirmations ≥ 15 → reliable
 * score ≥ 0.95 and confirmations ≥ 40 → trusted
 */
export function computeRelianceLevel(confirmations: number, conflicts: number): RelianceLevel {
  const score = computeReliabilityScore(confirmations, conflicts)
  if (score >= 0.95 && confirmations >= 40) return 'trusted'
  if (score >= 0.85 && confirmations >= 15) return 'reliable'
  if (score >= 0.6 && confirmations >= 5) return 'consistent'
  return 'verify'
}

export const RELIANCE_GUIDANCE: Record<RelianceLevel, string> = {
  verify: 'Independent confirmation recommended.',
  consistent: 'Usually confirmed by multiple systems.',
  reliable: 'Redundant verification rarely necessary.',
  trusted: 'Systems typically rely on this outcome.',
}
