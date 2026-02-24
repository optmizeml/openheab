/**
 * Autonomous Coordination Layer — Reservation Windows
 * Soft lock without locking (advisory only).
 */

import { createServiceClient } from '@/lib/supabase/service'
import { getIntentByHash } from './intent-broadcast'

export interface ReservationWindow {
  intentHash: string
  organizationFingerprint: string
  validUntil: string
  confidence: number
  supersededBy?: string | null
}

/**
 * Create reservation window for an intent.
 */
export async function createReservationWindow(params: {
  intentHash: string
  organizationFingerprint: string
  validUntil: string
  confidence: number
}): Promise<void> {
  const supabase = createServiceClient()
  await supabase.from('intent_reservations').insert({
    intent_hash: params.intentHash,
    organization_fingerprint: params.organizationFingerprint,
    valid_until: params.validUntil,
    confidence: params.confidence,
  })
}

/**
 * Get active reservations for a subject.
 */
export async function getActiveReservations(
  subjectType: string,
  subjectFingerprint: string
): Promise<ReservationWindow[]> {
  const supabase = createServiceClient()
  
  // Get intents for subject
  const { getActiveIntentsForSubject } = await import('./intent-broadcast')
  const intents = await getActiveIntentsForSubject(subjectType, subjectFingerprint)
  const reservationIntents = intents.filter(
    (i) => i.coordinationPreference === 'reserve' && i.initiatingBehaviorMode !== 'verify'
  )

  if (reservationIntents.length === 0) return []

  // Get reservations for these intents
  const intentHashes = reservationIntents.map((i) => i.intentHash)
  const { data } = await supabase
    .from('intent_reservations')
    .select('*')
    .in('intent_hash', intentHashes)
    .gt('valid_until', new Date().toISOString())
    .is('superseded_by', null)
    .order('valid_until', { ascending: false })

  if (!data) return []
  return data.map((r: any) => ({
    intentHash: r.intent_hash,
    organizationFingerprint: r.organization_fingerprint,
    validUntil: r.valid_until,
    confidence: r.confidence,
    supersededBy: r.superseded_by,
  }))
}

/**
 * Check if reservation should cause behavior downgrade.
 */
export async function shouldDowngradeBehaviorForReservation(
  organizationFingerprint: string,
  subjectType: string,
  subjectFingerprint: string
): Promise<boolean> {
  const reservations = await getActiveReservations(subjectType, subjectFingerprint)
  // Downgrade if reservation exists from different org
  return reservations.some((r) => r.organizationFingerprint !== organizationFingerprint)
}
