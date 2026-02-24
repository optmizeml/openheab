/**
 * ExecutionOS v2.3 — Replay protection for webhooks. Idempotent storage.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createHash } from 'crypto'

/**
 * Returns true if event was already seen (replay). Call before processing.
 * Inserts event_hash; if unique constraint fails, returns true.
 */
export async function isReplay(
  supabase: SupabaseClient,
  provider: string,
  eventHash: string
): Promise<boolean> {
  const { error } = await supabase.from('webhook_events').insert({
    provider,
    event_hash: eventHash,
  })
  if (error?.code === '23505') return true
  if (error) return false
  return false
}

export function hashEventPayload(payload: string): string {
  return createHash('sha256').update(payload).digest('hex')
}
