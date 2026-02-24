/**
 * V13.3 — Solo autopilot rate limits.
 * Max 2 suggestions per org per 24h, max 1 per subject per 24h, 6h cooldown.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

const MAX_PER_ORG_24H = 2
const MAX_PER_SUBJECT_24H = 1
const COOLDOWN_MS = 6 * 60 * 60 * 1000 // 6h

export interface SoloRateLimitResult {
  allowed: boolean
  reason?: 'org_limit' | 'subject_limit' | 'cooldown'
}

/**
 * Check if we can create a new suggest_autofix for this org and subject.
 * Uses operator_approvals (suggest_autofix) for counts.
 */
export async function checkSoloSuggestionRateLimit(
  supabase: SupabaseClient,
  organizationId: string,
  subjectHash: string
): Promise<SoloRateLimitResult> {
  const now = new Date()
  const since24h = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString()
  const since6h = new Date(now.getTime() - COOLDOWN_MS).toISOString()

  const { data: orgRows } = await supabase
    .from('operator_approvals')
    .select('id, created_at, subject_hash')
    .eq('organization_id', organizationId)
    .eq('approval_type', 'suggest_autofix')
    .gte('created_at', since24h)

  const list = (orgRows ?? []) as { id: string; created_at: string; subject_hash: string }[]
  if (list.length >= MAX_PER_ORG_24H) {
    return { allowed: false, reason: 'org_limit' }
  }

  const sameSubject = list.filter((r) => r.subject_hash === subjectHash)
  if (sameSubject.length >= MAX_PER_SUBJECT_24H) {
    return { allowed: false, reason: 'subject_limit' }
  }

  const lastAny = list.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0]
  if (lastAny && lastAny.created_at >= since6h) {
    return { allowed: false, reason: 'cooldown' }
  }

  return { allowed: true }
}
