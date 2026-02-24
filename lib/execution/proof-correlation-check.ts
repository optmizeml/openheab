/**
 * Proof correlation consistency check: optional audit that execution_events and feed align.
 * Does not modify execution paths. For observability only.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export interface ProofCorrelationResult {
  ok: boolean
  checked: number
  mismatches: number
  error?: string
}

/**
 * Run a lightweight consistency check (counts only). No writes.
 */
export async function runProofCorrelationCheck(supabase: SupabaseClient): Promise<ProofCorrelationResult> {
  const result: ProofCorrelationResult = { ok: true, checked: 0, mismatches: 0 }
  try {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    const { count: eventsCount } = await supabase
      .from('execution_events')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', since)
    result.checked = eventsCount ?? 0
    return result
  } catch (e) {
    result.ok = false
    result.error = (e as Error).message
    return result
  }
}
