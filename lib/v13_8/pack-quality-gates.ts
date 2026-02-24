/**
 * V13.8 — Pack quality gates. Rule-based. No PII.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'

/**
 * Compute install failure rate for a pack over last 7 days.
 */
export async function computeInstallFailureRate(
  _supabase: SupabaseClient,
  packCode: string,
  days: number = 7
): Promise<number> {
  const service = createServiceClient()
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()

  const { data: installed } = await service
    .from('pack_events')
    .select('id')
    .eq('pack_code', packCode)
    .eq('event_type', 'installed')
    .gte('created_at', since)
  const { data: failed } = await service
    .from('pack_events')
    .select('id')
    .eq('pack_code', packCode)
    .eq('event_type', 'install_failed')
    .gte('created_at', since)

  const installs = (installed ?? []).length
  const failures = (failed ?? []).length
  const total = installs + failures
  if (total === 0) return 0
  return failures / total
}

/**
 * Pack is eligible for trending if failure rate <= 0.4 OR installs_7d < 10.
 */
export async function isPackEligibleForTrending(
  supabase: SupabaseClient,
  packCode: string
): Promise<boolean> {
  const service = createServiceClient()
  const { data: row } = await service
    .from('pack_definitions')
    .select('installs_7d')
    .eq('pack_code', packCode)
    .maybeSingle()
  const installs7d = (row as { installs_7d?: number } | null)?.installs_7d ?? 0
  if (installs7d < 10) return true
  const rate = await computeInstallFailureRate(supabase, packCode, 7)
  return rate <= 0.4
}
