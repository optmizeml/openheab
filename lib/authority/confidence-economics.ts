/**
 * ECONOMIC LOCK-IN LAYER — SECTION 6: Confidence Economics
 * decision_confidence = verification_strength + historical_accuracy + network_consensus + blueprint_reliability + trust_tier
 * Higher confidence → systems can skip manual review.
 */

import { createClient } from '@/lib/supabase/server'
import type { VerificationBasisSummary } from './types'

const WEIGHTS = {
  verificationStrength: 0.35,
  historicalAccuracy: 0.25,
  networkConsensus: 0.2,
  blueprintReliability: 0.1,
  trustTier: 0.1,
} as const

/**
 * Compute decision confidence from verification basis and optional signals.
 */
export function computeDecisionConfidence(
  basis: VerificationBasisSummary,
  options?: {
    historicalAccuracy?: number
    networkConsensus?: number
    blueprintReliability?: number
    trustTier?: number
  }
): number {
  const verificationStrength = Math.min(1, (basis.classCount ?? 0) / 2) * (basis.verificationStrength ?? 0.8)
  const historicalAccuracy = options?.historicalAccuracy ?? basis.historicalAccuracy ?? 0.5
  const networkConsensus = options?.networkConsensus ?? basis.networkConsensus ?? 0.5
  const blueprintReliability = options?.blueprintReliability ?? basis.blueprintReliability ?? 0.5
  const trustTier = options?.trustTier ?? basis.trustTier ?? 0.5

  let score =
    verificationStrength * WEIGHTS.verificationStrength +
    historicalAccuracy * WEIGHTS.historicalAccuracy +
    networkConsensus * WEIGHTS.networkConsensus +
    blueprintReliability * WEIGHTS.blueprintReliability +
    trustTier * WEIGHTS.trustTier

  return Math.max(0, Math.min(1, score))
}

/**
 * Fetch historical accuracy for organization (from past authority decisions vs outcomes).
 */
export async function getHistoricalAccuracy(organizationId: string): Promise<number> {
  const supabase = await createClient()
  const { data: intents } = await supabase
    .from('transaction_intents')
    .select('decision')
    .limit(500)

  if (!intents || intents.length === 0) return 0.5

  const allowed = intents.filter((i: any) => i.decision === 'allow').length
  const disputed = await supabase
    .from('dispute_resolution_cases')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('liability_status', 'open')
    .then((r) => (r.data ?? []).length)

  const accuracy = 1 - Math.min(1, disputed / Math.max(1, allowed))
  return Math.max(0.3, accuracy)
}

/**
 * Fetch trust tier for organization (simplified: from subscription or config).
 */
export async function getTrustTier(organizationId: string): Promise<number> {
  const supabase = await createClient()
  const { data: sub } = await supabase
    .from('subscriptions')
    .select('plan_id')
    .eq('organization_id', organizationId)
    .limit(1)
    .single()

  if (!sub) return 0.5
  const plan = (sub as any).plan_id
  if (plan === 'enterprise' || plan === 'pro') return 0.9
  return 0.6
}
