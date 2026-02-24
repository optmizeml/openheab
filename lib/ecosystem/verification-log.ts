/**
 * ExecutionOS v2.4 — Cross-system verification log. No raw IP. SHA256 only.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createHash } from 'crypto'

function hash(s: string): string {
  return createHash('sha256').update(s || '').digest('hex')
}

export function logVerification(
  supabase: SupabaseClient,
  executionEventId: string,
  sourceIp: string | null,
  userAgent: string | null
): void {
  void Promise.resolve(
    supabase
      .from('verification_log')
      .insert({
        execution_event_id: executionEventId,
        source_ip_hash: hash(sourceIp ?? ''),
        user_agent_hash: hash(userAgent ?? ''),
      })
  ).catch(() => {})
}

export async function getVerificationCountPerEvent(
  supabase: SupabaseClient,
  executionEventId: string
): Promise<number> {
  const { count, error } = await supabase
    .from('verification_log')
    .select('*', { count: 'exact', head: true })
    .eq('execution_event_id', executionEventId)
  if (error) return 0
  return count ?? 0
}
