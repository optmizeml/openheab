/**
 * Autonomous Coordination Layer — Coordination Signal Generation
 * Generates advisory coordination recommendations.
 */

import { detectConflicts, type ConflictLevel } from './conflict-detector'
import { getActiveIntentsForSubject } from './intent-broadcast'
import type { IntentBroadcast } from './intent-broadcast'
import { createServiceClient } from '@/lib/supabase/service'

export type CoordinationSignal = 'proceed' | 'wait' | 'reverify' | 'avoid'

export interface CoordinationRecommendation {
  signal: CoordinationSignal
  conflictLevel: ConflictLevel
  reason: string
  recommendedDelayMs?: number
  reservationExists?: boolean
}

/**
 * Generate coordination recommendation.
 */
export async function generateCoordinationSignal(params: {
  subjectType: string
  subjectFingerprint: string
  currentIntentHash?: string
  behaviorMode?: string
}): Promise<CoordinationRecommendation> {
  // Get current intent hash if not provided
  let intentHash = params.currentIntentHash
  if (!intentHash) {
    const { getActiveIntentsForSubject } = await import('./intent-broadcast')
    const { deriveOrgFingerprint } = await import('@/lib/reputation/compute')
    const activeIntents = await getActiveIntentsForSubject(params.subjectType, params.subjectFingerprint)
    // Try to infer org from behavior mode or use first intent
    if (activeIntents.length > 0) {
      intentHash = activeIntents[0].intentHash
    }
  }

  const conflictResult = await detectConflicts(
    params.subjectType,
    params.subjectFingerprint,
    intentHash
  )

  // Check for reservations
  const supabase = createServiceClient()
  const { getActiveReservations } = await import('./reservation')
  const reservations = await getActiveReservations(params.subjectType, params.subjectFingerprint)
  const reservationExists = reservations.length > 0

  // Generate signal based on conflict level
  if (conflictResult.level === 'no_conflict') {
    return {
      signal: 'proceed',
      conflictLevel: 'no_conflict',
      reason: conflictResult.reason,
      reservationExists,
    }
  } else if (conflictResult.level === 'likely_conflict') {
    return {
      signal: 'avoid',
      conflictLevel: 'likely_conflict',
      reason: conflictResult.reason,
      reservationExists,
    }
  } else if (conflictResult.level === 'possible_conflict') {
    // Check if counterparty has high reliability
    const counterpartyIntent = conflictResult.conflictingIntents[0]
    if (counterpartyIntent) {
      const { data: rep } = await supabase
        .from('org_reputation_cache')
        .select('payload_json')
        .eq('org_fingerprint', counterpartyIntent.organizationFingerprint)
        .maybeSingle()

      const reliability =
        (rep?.payload_json as { reliability?: { temporal_accuracy?: number } } | undefined)?.reliability
          ?.temporal_accuracy ?? 0.5

      if (reliability > 0.9 && params.behaviorMode !== 'delegated') {
        return {
          signal: 'wait',
          conflictLevel: 'possible_conflict',
          reason: `High-reliability counterparty detected. ${conflictResult.reason}`,
          recommendedDelayMs: 30000, // 30 seconds default
          reservationExists,
        }
      }
    }

    return {
      signal: 'reverify',
      conflictLevel: 'possible_conflict',
      reason: conflictResult.reason,
      reservationExists,
    }
  }

  // Default to proceed if reservation exists but no conflict
  if (reservationExists) {
    return {
      signal: 'wait',
      conflictLevel: 'no_conflict',
      reason: 'Reservation window active',
      recommendedDelayMs: 60000, // 1 minute default
      reservationExists: true,
    }
  }

  return {
    signal: 'proceed',
    conflictLevel: 'no_conflict',
    reason: 'No conflicts detected',
    reservationExists: false,
  }
}

/**
 * Get coordination preference string for headers.
 */
export function getCoordinationPreferenceHeader(preference: string): string {
  if (preference === 'reserve') return 'reservable'
  if (preference === 'align') return 'alignable'
  return 'advisory'
}

/**
 * Get conflict risk header.
 */
export function getConflictRiskHeader(conflictLevel: ConflictLevel): string {
  if (conflictLevel === 'likely_conflict') return 'high'
  if (conflictLevel === 'possible_conflict') return 'medium'
  return 'low'
}
