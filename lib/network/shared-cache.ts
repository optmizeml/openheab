/**
 * PROTOCOL-LEVEL CACHING — Shared state cache for fast verification.
 * When same event verified repeatedly across orgs, subsequent verification resolves instantly.
 */

import { createClient } from '@/lib/supabase/server'

/**
 * Store canonical state hash for a subject (after verification).
 */
export async function storeCanonicalHash(params: {
  subjectFingerprint: string
  canonicalStateHash: string
  orgScope?: string | null
}): Promise<void> {
  const supabase = await createClient()
  const now = new Date().toISOString()
  await supabase
    .from('shared_state_cache')
    .upsert(
      {
        subject_fingerprint: params.subjectFingerprint,
        canonical_state_hash: params.canonicalStateHash,
        last_confirmed_at: now,
        org_scope: params.orgScope ?? null,
      },
      { onConflict: 'subject_fingerprint,canonical_state_hash' }
    )
}

/**
 * Fast lookup: if this subject+hash was already confirmed, return true and last_confirmed_at.
 */
export async function fastVerifyLookup(params: {
  subjectFingerprint: string
  canonicalStateHash: string
}): Promise<{ hit: boolean; lastConfirmedAt?: string }> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('shared_state_cache')
    .select('last_confirmed_at')
    .eq('subject_fingerprint', params.subjectFingerprint)
    .eq('canonical_state_hash', params.canonicalStateHash)
    .limit(1)
    .maybeSingle()
  if (!data) return { hit: false }
  return {
    hit: true,
    lastConfirmedAt: (data as any).last_confirmed_at,
  }
}
