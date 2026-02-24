/**
 * ZERO-TOUCH IDENTITY & ACCESS CONTINUITY — PART 3: Trusted Device Memory
 * Services remember devices. Track fingerprints that are accepted without MFA.
 */

import { createClient } from '@/lib/supabase/server'
import type { IdentityPresence, DeviceFingerprint } from './types'

/**
 * Generate device fingerprint hash from browser characteristics (no PII).
 */
export function generateDeviceFingerprint(): string {
  const components: string[] = []
  if (typeof navigator !== 'undefined') {
    components.push(navigator.userAgent || '')
    components.push(navigator.language || '')
    components.push(String(navigator.hardwareConcurrency || ''))
    components.push(String((navigator as Navigator & { deviceMemory?: number }).deviceMemory || ''))
  }
  const combined = components.join('|')
  let hash = 0
  for (let i = 0; i < combined.length; i++) {
    const char = combined.charCodeAt(i)
    hash = (hash << 5) - hash + char
    hash |= 0
  }
  return Math.abs(hash).toString(36)
}

/**
 * Record device fingerprint when login succeeds without MFA → mark trusted.
 */
export async function recordTrustedDevice(
  presenceId: string,
  fingerprintHash: string,
  acceptedByService: boolean
): Promise<DeviceFingerprint> {
  const supabase = await createClient()
  const { data: existing } = await supabase
    .from('device_fingerprints')
    .select('*')
    .eq('presence_id', presenceId)
    .eq('fingerprint_hash', fingerprintHash)
    .single()

  const trustScore = acceptedByService ? 0.9 : 0.5
  const challengeRate = acceptedByService ? 0.0 : 0.1

  if (existing) {
    const { data: updated } = await supabase
      .from('device_fingerprints')
      .update({
        accepted_by_service: acceptedByService,
        last_seen_at: new Date().toISOString(),
        challenge_rate: challengeRate,
        trust_score: Math.min(1, (existing.trust_score ?? 0.5) * 0.9 + trustScore * 0.1),
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
      .select()
      .single()
    return mapFingerprint(updated!)
  }

  const { data: created } = await supabase
    .from('device_fingerprints')
    .insert({
      presence_id: presenceId,
      fingerprint_hash: fingerprintHash,
      accepted_by_service: acceptedByService,
      trust_score: trustScore,
      challenge_rate: challengeRate,
    })
    .select()
    .single()

  return mapFingerprint(created!)
}

/**
 * When MFA appears → lower trustScore but do NOT invalidate immediately.
 */
export async function recordMfaChallenge(
  presenceId: string,
  fingerprintHash: string
): Promise<void> {
  const supabase = await createClient()
  const { data: existing } = await supabase
    .from('device_fingerprints')
    .select('*')
    .eq('presence_id', presenceId)
    .eq('fingerprint_hash', fingerprintHash)
    .single()

  if (existing) {
    const currentRate = (existing as any).challenge_rate ?? 0
    const newRate = Math.min(1, currentRate * 0.8 + 0.2)
    const currentScore = (existing as any).trust_score ?? 0.5
    const newScore = Math.max(0.1, currentScore * 0.95)

    await supabase
      .from('device_fingerprints')
      .update({
        challenge_rate: newRate,
        trust_score: newScore,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
  }
}

/**
 * Mark a device fingerprint as trusted (e.g. after MFA). Optional update for challenge rate.
 */
export async function markFingerprintTrusted(_fingerprintId: string, _mfaRequired: boolean): Promise<void> {
  // No-op: recordTrustedDevice already marks as accepted; callers use this for audit/rate updates.
}

/**
 * Get trusted fingerprints for presence (prefer highest trustScore).
 */
export async function getTrustedFingerprints(presenceId: string): Promise<DeviceFingerprint[]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('device_fingerprints')
    .select('*')
    .eq('presence_id', presenceId)
    .eq('accepted_by_service', true)
    .order('trust_score', { ascending: false })
    .limit(10)

  return (data ?? []).map(mapFingerprint)
}

/**
 * Access engine preference: trusted device → known cookies → explore login.
 */
export async function getBestAccessPath(
  presenceId: string,
  currentFingerprintHash: string
): Promise<'trusted_device' | 'known_cookies' | 'explore_login'> {
  const trusted = await getTrustedFingerprints(presenceId)
  const currentTrusted = trusted.find((f) => f.fingerprintHash === currentFingerprintHash)

  if (currentTrusted && currentTrusted.trustScore >= 0.7 && currentTrusted.challengeRate < 0.2) {
    return 'trusted_device'
  }

  const supabase = await createClient()
  const { data: vault } = await supabase
    .from('session_vaults')
    .select('*')
    .eq('user_id', (await getPresenceUserId(presenceId)) ?? '')
    .order('last_validated_at', { ascending: false })
    .limit(1)
    .single()

  if (vault) {
    const validated = new Date((vault as any).last_validated_at)
    const ageHours = (Date.now() - validated.getTime()) / (1000 * 60 * 60)
    if (ageHours < 24) return 'known_cookies'
  }

  return 'explore_login'
}

async function getPresenceUserId(presenceId: string): Promise<string | null> {
  const supabase = await createClient()
  const { data } = await supabase.from('identity_presences').select('user_id').eq('id', presenceId).single()
  return (data as any)?.user_id ?? null
}

function mapFingerprint(row: any): DeviceFingerprint {
  return {
    id: row.id,
    presenceId: row.presence_id,
    fingerprintHash: row.fingerprint_hash,
    acceptedByService: row.accepted_by_service,
    lastSeenAt: new Date(row.last_seen_at),
    challengeRate: parseFloat(row.challenge_rate ?? 0),
    trustScore: parseFloat(row.trust_score ?? 0.5),
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}
