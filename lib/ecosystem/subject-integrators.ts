/**
 * ExecutionOS v2.4 — Counterparty auto-discovery. Store hashed integrator per subject.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createHash } from 'crypto'

function integratorHash(name: string): string {
  return createHash('sha256').update((name || '').trim().toLowerCase()).digest('hex')
}

export async function recordIntegrator(
  supabase: SupabaseClient,
  subjectHash: string,
  integratorName: string
): Promise<void> {
  const ih = integratorHash(integratorName)
  const now = new Date().toISOString()
  const { data: existing } = await supabase
    .from('subject_integrators')
    .select('first_seen_at')
    .eq('subject_hash', subjectHash)
    .eq('integrator_hash', ih)
    .maybeSingle()
  if (existing?.first_seen_at) {
    await supabase
      .from('subject_integrators')
      .update({ last_seen_at: now })
      .eq('subject_hash', subjectHash)
      .eq('integrator_hash', ih)
  } else {
    await supabase.from('subject_integrators').insert({
      subject_hash: subjectHash,
      integrator_hash: ih,
      first_seen_at: now,
      last_seen_at: now,
    })
  }
}

export async function getIntegratorCountForSubject(
  supabase: SupabaseClient,
  subjectHash: string
): Promise<number> {
  const { count, error } = await supabase
    .from('subject_integrators')
    .select('*', { count: 'exact', head: true })
    .eq('subject_hash', subjectHash)
  if (error) return 0
  return count ?? 0
}
