/**
 * Counterparty handshake state: none | observed | recurring | established.
 * observed: first irreversible; recurring: >=5 irreversible; established: behaviorMode >= passive.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { isModeAtLeast, type BehaviorMode } from './behavior-modes'

export type HandshakeLevel = 'none' | 'observed' | 'recurring' | 'established'

/**
 * Get handshake level for org + counterparty.
 */
export async function getHandshakeLevel(
  supabase: SupabaseClient,
  orgId: string,
  counterpartyFingerprint: string
): Promise<HandshakeLevel> {
  const { data } = await supabase
    .from('network_handshakes')
    .select('handshake_level')
    .eq('org_id', orgId)
    .eq('counterparty_fingerprint', counterpartyFingerprint)
    .single()
  const level = (data as any)?.handshake_level
  if (
    level === 'none' ||
    level === 'observed' ||
    level === 'recurring' ||
    level === 'established'
  ) {
    return level
  }
  return 'none'
}

/**
 * Update handshake after edge/behavior change.
 * observed: first irreversible; recurring: >=5 irreversible; established: behaviorMode >= passive
 */
export async function updateHandshake(
  supabase: SupabaseClient,
  params: {
    orgId: string
    counterpartyFingerprint: string
    irreversibleCount: number
    behaviorMode: BehaviorMode
    lastConfirmedExecutionEvent?: string | null
  }
): Promise<HandshakeLevel> {
  let level: HandshakeLevel = 'none'
  if (params.irreversibleCount >= 1) level = 'observed'
  if (params.irreversibleCount >= 5) level = 'recurring'
  if (isModeAtLeast(params.behaviorMode, 'passive')) level = 'established'

  const now = new Date().toISOString()
  await supabase.from('network_handshakes').upsert(
    {
      org_id: params.orgId,
      counterparty_fingerprint: params.counterpartyFingerprint,
      last_seen_mode: params.behaviorMode,
      last_confirmed_execution_event: params.lastConfirmedExecutionEvent ?? null,
      handshake_level: level,
      updated_at: now,
    },
    { onConflict: 'org_id,counterparty_fingerprint' }
  )
  return level
}

/**
 * Get handshake level and last_seen_mode for verification page.
 */
export async function getHandshakeForVerification(
  supabase: SupabaseClient,
  orgId: string,
  counterpartyFingerprint: string
): Promise<{ handshakeLevel: HandshakeLevel; lastSeenMode: string }> {
  const { data } = await supabase
    .from('network_handshakes')
    .select('handshake_level, last_seen_mode')
    .eq('org_id', orgId)
    .eq('counterparty_fingerprint', counterpartyFingerprint)
    .single()
  const row = data as any
  return {
    handshakeLevel:
      row?.handshake_level === 'observed' ||
      row?.handshake_level === 'recurring' ||
      row?.handshake_level === 'established'
        ? row.handshake_level
        : 'none',
    lastSeenMode: row?.last_seen_mode ?? 'verify',
  }
}
