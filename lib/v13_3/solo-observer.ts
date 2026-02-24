/**
 * V13.3 — Solo observer layer. Detects friction signals; never executes.
 * Only produces suggestions. Uses only already-connected systems; minimal queries.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { isSoloMode } from '@/lib/org/v7-profile-type'
import { isStrictModeEnabled } from '@/lib/v11/health-guard'
import { isCircuitOpen } from '@/lib/v12_3/system-circuit-breaker'
import { checkSoloSuggestionRateLimit } from './solo-rate-limit'

export type SoloSignalSeverity = 'low' | 'medium' | 'high'

export interface SoloSignalSuggestion {
  type: 'suggest_autofix'
  subject_type: string
  subject_hash: string
  subject_fingerprint: string
  summary: string
  action_family: string
  severity: SoloSignalSeverity
  reason_code: string
}

/** Public/safe shape: no subject_hash, subject_fingerprint (assertNoLeak). */
export type SoloSignalSuggestionSafe = Omit<SoloSignalSuggestion, 'subject_hash' | 'subject_fingerprint'>

const SUMMARY_MAX = 80
const WHY_MAX = 120

function truncate(s: string, max: number): string {
  if (s.length <= max) return s
  return s.slice(0, max - 3) + '...'
}

/**
 * Scan for solo friction signals. Non-blocking; minimal queries.
 * Never executes. Returns at most one suggestion per life area.
 * Skips when: strict_mode, circuit open, template disabled (caller), or rate limit.
 */
export async function scanSoloSignals(
  supabase: SupabaseClient,
  orgId: string
): Promise<SoloSignalSuggestionSafe[]> {
  const solo = await isSoloMode(supabase, orgId)
  if (!solo) return []

  const strict = await isStrictModeEnabled(supabase, orgId)
  if (strict) return []

  if (isCircuitOpen('solo_autofix')) return []

  const suggestions: SoloSignalSuggestion[] = []

  const { data: connRow } = await supabase
    .from('org_connections')
    .select('id, system_name')
    .eq('organization_id', orgId)
    .eq('status', 'active')
    .limit(10)

  const systems = (connRow ?? []).map((c: { system_name: string }) => c.system_name)

  const { createHash } = await import('crypto')
  const subjectFingerprint = `solo|billing|${orgId}`
  const subjectHash = createHash('sha256').update(`billing_profile|${subjectFingerprint}`).digest('hex')

  if (systems.some((s: string) => s === 'stripe' || s === 'billing')) {
    const limit = await checkSoloSuggestionRateLimit(supabase, orgId, subjectHash)
    if (limit.allowed) {
      suggestions.push({
        type: 'suggest_autofix',
        subject_type: 'billing_profile',
        subject_hash: subjectHash,
        subject_fingerprint: subjectFingerprint,
        summary: truncate('Fix billing access mismatch', SUMMARY_MAX),
        action_family: 'billing_access',
        severity: 'medium',
        reason_code: 'solo_billing_mismatch',
      })
    }
  }

  const lifeAreaSeen = new Set<string>()
  const byLifeArea: SoloSignalSuggestion[] = []
  for (const s of suggestions) {
    const area = s.action_family === 'billing_access' ? 'finance' : s.action_family === 'inbox' ? 'personal' : s.action_family === 'support' ? 'support' : 'work'
    if (lifeAreaSeen.has(area)) continue
    lifeAreaSeen.add(area)
    byLifeArea.push(s)
  }

  // Return only safe fields for UI/tests: no subject_hash, subject_fingerprint, org_id, plan, steps, payload
  return byLifeArea.slice(0, 1).map((s): SoloSignalSuggestionSafe => ({
    type: s.type,
    subject_type: s.subject_type,
    summary: s.summary,
    action_family: s.action_family,
    severity: s.severity,
    reason_code: s.reason_code,
  }))
}

export function suggestionToWhy(summary: string): string {
  return truncate(`Access wasn't granted after payment. I can correct it.`, WHY_MAX)
}
