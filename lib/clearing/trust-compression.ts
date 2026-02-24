/**
 * ExecutionOS v2.4 — Trust compression score. Informational.
 * Formula: 1 / (1 + drift_rate + (1 - stability_score)). Range 0–1.
 * Higher = less verification friction needed.
 */

export function computeTrustCompression(stabilityScore: number, driftRate: number): number {
  const denom = 1 + driftRate + (1 - stabilityScore)
  if (denom <= 0) return 0
  return Math.max(0, Math.min(1, 1 / denom))
}
