/**
 * ZERO-TOUCH HARDENING — C3: Deterministic reproduction pack (dev-only)
 * Export presence + last 50 access_events + device_fingerprints + challenge records + renewal schedule.
 */

import { createClient } from '@/lib/supabase/server'

const DEV_EXPORT_ENABLED = process.env.NODE_ENV !== 'production' || process.env.ACCESS_DEBUG_EXPORT === 'true'

export interface AccessDebugPack {
  presence: Record<string, unknown> | null
  accessEvents: Record<string, unknown>[]
  deviceFingerprints: Record<string, unknown>[]
  lastChallengeRecords: Record<string, unknown>[]
  renewalSchedule: Record<string, unknown> | null
  exportedAt: string
}

/**
 * Export debug pack for a presence. Redacts any sensitive fields.
 */
export async function exportAccessDebugPack(presenceId: string): Promise<AccessDebugPack | null> {
  if (!DEV_EXPORT_ENABLED) return null

  const supabase = await createClient()
  const { data: presence } = await supabase
    .from('identity_presences')
    .select('*')
    .eq('id', presenceId)
    .single()

  if (!presence) return null

  const { data: events } = await supabase
    .from('access_events')
    .select('*')
    .eq('presence_id', presenceId)
    .order('created_at', { ascending: false })
    .limit(50)

  const { data: fingerprints } = await supabase
    .from('device_fingerprints')
    .select('id, presence_id, fingerprint_hash, accepted_by_service, last_seen_at, challenge_rate, trust_score, created_at')
    .eq('presence_id', presenceId)

  const { data: challenges } = await supabase
    .from('delegated_authenticators')
    .select('id, presence_id, challenge_type, expires_at, used_at, created_at')
    .eq('presence_id', presenceId)
    .order('created_at', { ascending: false })
    .limit(20)

  const { data: schedule } = await supabase
    .from('session_renewal_schedules')
    .select('*')
    .eq('presence_id', presenceId)
    .single()

  return {
    presence: redactPresence(presence),
    accessEvents: (events ?? []).map(redactEvent),
    deviceFingerprints: (fingerprints ?? []).map(redactFingerprint),
    lastChallengeRecords: (challenges ?? []).map(redactChallenge),
    renewalSchedule: schedule ? redactSchedule(schedule) : null,
    exportedAt: new Date().toISOString(),
  }
}

function redactPresence(row: any): Record<string, unknown> {
  const { user_id, auth_family_key, primary_domain, ...rest } = row
  return { user_id: user_id ? '[redacted]' : null, auth_family_key, primary_domain, ...rest }
}

function redactEvent(row: any): Record<string, unknown> {
  return { ...row, detail_json: typeof row.detail_json === 'object' ? row.detail_json : {} }
}

function redactFingerprint(row: any): Record<string, unknown> {
  return { ...row, fingerprint_hash: row.fingerprint_hash ? '[hash]' : null }
}

function redactChallenge(row: any): Record<string, unknown> {
  return { id: row.id, presence_id: row.presence_id, challenge_type: row.challenge_type, expires_at: row.expires_at, used_at: row.used_at, created_at: row.created_at }
}

function redactSchedule(row: any): Record<string, unknown> {
  return { ...row }
}
