/**
 * DOP — Deterministic Outcome Policy. Advisory only; same input → same output.
 * No org identity; no obligation; never weakens guardian gates.
 */

import { createHash } from 'crypto'

/**
 * OutcomePolicy — Recommended default behavior for an external system given a verified outcome.
 *
 * proceed: State is reliable and stable.
 * wait: Another system likely to act or state unstable.
 * record_only: Outcome final but not owned by this system.
 * reconcile: Conflict or drift possible.
 * ignore: Outcome not relevant to subject.
 */
export type OutcomePolicy = 'proceed' | 'wait' | 'record_only' | 'reconcile' | 'ignore'

/** OLT reliance level (verify | consistent | reliable | trusted). */
export type PolicyRelianceLevel = 'verify' | 'consistent' | 'reliable' | 'trusted'

/** CODC coordination level. */
export type PolicyCoordinationLevel = 'isolated' | 'observed' | 'aligned' | 'synchronized'

/** AOR role. */
export type PolicyRole = 'executor' | 'confirmer' | 'observer'

export type DriftStatus = 'aligned' | 'lagging' | 'diverged'

export interface OutcomePolicyContext {
  /** v2: Drift status (aligned | lagging | diverged). */
  drift_status: DriftStatus
  /** OLT reliance level for subject. */
  reliance_level: PolicyRelianceLevel
  /** CODC coordination level for subject. */
  coordination_level: PolicyCoordinationLevel
  /** AOR role for this org on subject. */
  role: PolicyRole
  /** CPG causal links count (0 = no causal relation). */
  causal_depth: number
  /** True if conflict recorded for subject in last 24h. */
  conflict_recent: boolean
  /** Event is canonical (firm/irreversible + truth source). */
  canonical: boolean
}

const POLICY_EXPLANATIONS: Record<OutcomePolicy, string> = {
  proceed: 'This outcome is stable across systems.',
  wait: 'Another system may update this shortly.',
  record_only: 'This system typically records the result.',
  reconcile: 'Different outcomes were observed recently.',
  ignore: 'This outcome does not affect this process.',
}

/**
 * Deterministic policy. Order of rules matters.
 * v2: Updated precedence with drift_status.
 * 1. IF drift_status = diverged → reconcile
 * 2. ELSE IF conflict_recent → reconcile
 * 3. ELSE IF reliance = trusted AND role = executor → proceed
 * 4. ELSE IF reliance ≥ reliable AND coordination ≥ aligned → proceed
 * 5. ELSE IF role = confirmer → record_only
 * 6. ELSE IF coordination = observed → wait
 * 7. ELSE IF no causal relation → ignore
 * 8. ELSE → wait
 */
export function determineOutcomePolicy(context: OutcomePolicyContext): OutcomePolicy {
  if (context.drift_status === 'diverged') return 'reconcile'
  if (context.conflict_recent) return 'reconcile'
  if (context.reliance_level === 'trusted' && context.role === 'executor') return 'proceed'
  const relianceReliableOrTrusted =
    context.reliance_level === 'reliable' || context.reliance_level === 'trusted'
  const coordinationAlignedOrSync =
    context.coordination_level === 'aligned' || context.coordination_level === 'synchronized'
  if (relianceReliableOrTrusted && coordinationAlignedOrSync) return 'proceed'
  if (context.role === 'confirmer') return 'record_only'
  if (context.coordination_level === 'observed') return 'wait'
  if (context.causal_depth === 0) return 'ignore'
  return 'wait'
}

export function getPolicyExplanation(policy: OutcomePolicy): string {
  return POLICY_EXPLANATIONS[policy]
}

/**
 * policy_hash = sha256(subject_hash + drift_status + reliance_level + coordination_level + role + canonical + causal_hash).
 * v2: Includes drift_status and causal_hash for stability.
 */
export function computePolicyHash(
  subjectHash: string,
  driftStatus: string,
  relianceLevel: string,
  coordinationLevel: string,
  role: string,
  canonical: boolean,
  causalHash: string
): string {
  const payload = `${subjectHash}|${driftStatus}|${relianceLevel}|${coordinationLevel}|${role}|${canonical}|${causalHash}`
  return createHash('sha256').update(payload).digest('hex')
}

/**
 * causal_chain_hash = sha256(concatenated sorted link ids).
 */
export function computeCausalChainHash(linkIds: number[]): string {
  const sorted = [...linkIds].sort((a, b) => a - b)
  const concatenated = sorted.join('|')
  return createHash('sha256').update(concatenated).digest('hex')
}

export { POLICY_EXPLANATIONS }
