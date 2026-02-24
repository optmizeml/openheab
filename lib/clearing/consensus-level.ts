/**
 * ExecutionOS v2.4 — Policy consensus metric. Deterministic.
 * Levels: isolated | multi-party | converged | widely_confirmed
 */

export type ConsensusLevel = 'isolated' | 'multi-party' | 'converged' | 'widely_confirmed'

/**
 * Derive consensus from coordination_level, integrator count, confirmations.
 */
export function computeConsensusLevel(
  coordinationLevel: string,
  integratorCount: number,
  confirmations: number
): ConsensusLevel {
  const multiParty = coordinationLevel !== 'isolated' || integratorCount >= 2
  if (!multiParty) return 'isolated'
  if (confirmations >= 10 && integratorCount >= 2) return 'widely_confirmed'
  if (confirmations >= 3 || integratorCount >= 3) return 'converged'
  return 'multi-party'
}
