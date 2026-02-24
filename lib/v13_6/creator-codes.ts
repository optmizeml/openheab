/**
 * V13.6 — Creator codes. Deterministic, no PII. No org identifiers exposed.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createHash } from 'crypto'
import { createServiceClient } from '@/lib/supabase/service'

const CREATOR_CODE_LENGTH = 10
const CREATOR_CODE_REGEX = /^[A-Z0-9]{6,16}$/

/**
 * Deterministic creator_code from orgId: sha256 -> first 10 hex chars, uppercase.
 * Matches [A-Z0-9].
 */
export function getCreatorCodeForOrg(orgId: string): string {
  const hash = createHash('sha256').update(orgId).digest('hex')
  return hash.slice(0, CREATOR_CODE_LENGTH).toUpperCase()
}

/**
 * Validate creator code format. No resolution to org.
 */
export function validateCreatorCode(code: string): boolean {
  return typeof code === 'string' && CREATOR_CODE_REGEX.test(code.trim())
}

/**
 * Register or get existing creator code for org. Uses org_id_hash (sha256), no org id stored.
 * Returns creator_code.
 */
export async function ensureCreatorCodeRegistered(
  _supabase: SupabaseClient,
  orgId: string
): Promise<string> {
  const service = createServiceClient()
  const org_id_hash = createHash('sha256').update(`org|${orgId}`).digest('hex')
  const creator_code = getCreatorCodeForOrg(orgId)

  const { data: existing } = await service
    .from('creator_codes')
    .select('creator_code')
    .eq('org_id_hash', org_id_hash)
    .maybeSingle()

  if (existing) return (existing as { creator_code: string }).creator_code

  try {
    await service
      .from('creator_codes')
      .upsert({ org_id_hash, creator_code }, { onConflict: 'org_id_hash' })
      .select()
      .single()
  } catch {
    // Best-effort; ignore
  }

  const { data: row } = await service
    .from('creator_codes')
    .select('creator_code')
    .eq('org_id_hash', org_id_hash)
    .maybeSingle()

  return (row as { creator_code: string } | null)?.creator_code ?? creator_code
}
