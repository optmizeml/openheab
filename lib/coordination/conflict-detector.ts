/**
 * Autonomous Coordination Layer — Conflict Detection Engine
 * Detects potential conflicts between active intents for the same subject.
 */

import { createServiceClient } from '@/lib/supabase/service'
import { getActiveIntentsForSubject } from './intent-broadcast'
import type { IntentBroadcast } from './intent-broadcast'

export type ConflictLevel = 'no_conflict' | 'possible_conflict' | 'likely_conflict'

export interface ConflictDetectionResult {
  level: ConflictLevel
  conflictingIntents: IntentBroadcast[]
  confidence: number
  reason: string
}

/**
 * Check if two desired states are incompatible.
 */
function areStatesIncompatible(stateA: string, stateB: string): boolean {
  // Exact match is compatible
  if (stateA === stateB) return false

  // Common incompatible patterns
  const incompatiblePairs = [
    ['open', 'closed'],
    ['active', 'inactive'],
    ['enabled', 'disabled'],
    ['pending', 'completed'],
    ['started', 'stopped'],
  ]

  for (const [a, b] of incompatiblePairs) {
    if (
      (stateA.toLowerCase().includes(a) && stateB.toLowerCase().includes(b)) ||
      (stateA.toLowerCase().includes(b) && stateB.toLowerCase().includes(a))
    ) {
      return true
    }
  }

  // If states are different and not obviously compatible, consider possible conflict
  return stateA !== stateB
}

/**
 * Compute conflict probability based on network metrics.
 */
async function computeConflictProbability(
  intentA: IntentBroadcast,
  intentB: IntentBroadcast
): Promise<number> {
  const supabase = createServiceClient()

  // Get temporal accuracy for both orgs
  const { data: repA } = await supabase
    .from('org_reputation_cache')
    .select('payload_json')
    .eq('org_fingerprint', intentA.organizationFingerprint)
    .maybeSingle()

  const { data: repB } = await supabase
    .from('org_reputation_cache')
    .select('payload_json')
    .eq('org_fingerprint', intentB.organizationFingerprint)
    .maybeSingle()

  const temporalAccuracyA =
    (repA?.payload_json as { reliability?: { temporal_accuracy?: number } } | undefined)?.reliability
      ?.temporal_accuracy ?? 0.5
  const temporalAccuracyB =
    (repB?.payload_json as { reliability?: { temporal_accuracy?: number } } | undefined)?.reliability
      ?.temporal_accuracy ?? 0.5

  // Higher temporal accuracy = lower conflict probability
  const avgAccuracy = (temporalAccuracyA + temporalAccuracyB) / 2

  // Behavior mode impact
  const behaviorModeOrder: Record<string, number> = {
    verify: 0,
    assisted: 1,
    passive: 2,
    delegated: 3,
  }
  const modeA = behaviorModeOrder[intentA.initiatingBehaviorMode] ?? 0
  const modeB = behaviorModeOrder[intentB.initiatingBehaviorMode] ?? 0
  const modeDiff = Math.abs(modeA - modeB)

  // Higher mode difference = higher conflict probability
  const modeConflictFactor = modeDiff / 3

  // Confidence level impact
  const avgConfidence = (intentA.confidenceLevel + intentB.confidenceLevel) / 2
  const confidenceConflictFactor = 1 - avgConfidence

  // Historical contradictions
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
  const { count: contradictionCount } = await supabase
    .from('coordination_outcomes')
    .select('*', { count: 'exact', head: true })
    .or(
      `and(organization_fingerprint_a.eq.${intentA.organizationFingerprint},organization_fingerprint_b.eq.${intentB.organizationFingerprint}),and(organization_fingerprint_a.eq.${intentB.organizationFingerprint},organization_fingerprint_b.eq.${intentA.organizationFingerprint})`
    )
    .eq('conflict_detected', true)
    .gte('created_at', since)

  const historicalConflictFactor = Math.min((contradictionCount ?? 0) / 10, 1)

  // Combine factors
  const conflictProbability =
    (1 - avgAccuracy) * 0.3 + modeConflictFactor * 0.2 + confidenceConflictFactor * 0.3 + historicalConflictFactor * 0.2

  return Math.min(Math.max(conflictProbability, 0), 1)
}

/**
 * Detect conflicts for a subject.
 */
export async function detectConflicts(
  subjectType: string,
  subjectFingerprint: string,
  currentIntentHash?: string
): Promise<ConflictDetectionResult> {
  const activeIntents = await getActiveIntentsForSubject(subjectType, subjectFingerprint)

  // Filter out current intent if provided
  const otherIntents = currentIntentHash
    ? activeIntents.filter((i) => i.intentHash !== currentIntentHash)
    : activeIntents

  if (otherIntents.length === 0) {
    return {
      level: 'no_conflict',
      conflictingIntents: [],
      confidence: 1.0,
      reason: 'No other active intents',
    }
  }

  // Check for incompatible states
  const currentIntent = currentIntentHash
    ? activeIntents.find((i) => i.intentHash === currentIntentHash)
    : null

  if (!currentIntent) {
    // No current intent to compare against
    return {
      level: 'no_conflict',
      conflictingIntents: [],
      confidence: 1.0,
      reason: 'No current intent specified',
    }
  }

  const conflictingIntents = otherIntents.filter((intent) =>
    areStatesIncompatible(currentIntent.desiredState, intent.desiredState)
  )

  if (conflictingIntents.length === 0) {
    return {
      level: 'no_conflict',
      conflictingIntents: [],
      confidence: 1.0,
      reason: 'All intents have compatible desired states',
    }
  }

  // Compute conflict probability for each conflicting intent
  const conflictProbs = await Promise.all(
    conflictingIntents.map((intent) => computeConflictProbability(currentIntent, intent))
  )

  if (conflictProbs.length === 0) {
    return {
      level: 'no_conflict',
      conflictingIntents: [],
      confidence: 1.0,
      reason: 'No conflicting intents',
    }
  }

  const maxConflictProb = Math.max(...conflictProbs)
  const avgConflictProb = conflictProbs.reduce((a, b) => a + b, 0) / conflictProbs.length

  if (maxConflictProb >= 0.7) {
    return {
      level: 'likely_conflict',
      conflictingIntents,
      confidence: maxConflictProb,
      reason: `High conflict probability (${Math.round(maxConflictProb * 100)}%) based on network metrics`,
    }
  } else if (avgConflictProb >= 0.4) {
    return {
      level: 'possible_conflict',
      conflictingIntents,
      confidence: avgConflictProb,
      reason: `Possible conflict (${Math.round(avgConflictProb * 100)}% probability)`,
    }
  } else {
    return {
      level: 'no_conflict',
      conflictingIntents: [],
      confidence: 1 - avgConflictProb,
      reason: 'Low conflict probability despite incompatible states',
    }
  }
}
