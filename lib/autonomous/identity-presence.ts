/**
 * ZERO-TOUCH IDENTITY & ACCESS CONTINUITY — PART 1: Identity Presence Model
 * Track whether ExecutionOS is "recognized" by the service — not just logged in.
 */

import { createClient } from '@/lib/supabase/server'
import { normalizeDomainToAuthFamily } from './access-engine'
import type { IdentityPresence, TrustLevel, RiskState } from './types'

/**
 * Get or create identity presence for user/authFamilyKey/domain.
 */
export async function getOrCreateIdentityPresence(
  userId: string,
  authFamilyKey: string,
  primaryDomain: string
): Promise<IdentityPresence> {
  const supabase = await createClient()
  const { data: existing } = await supabase
    .from('identity_presences')
    .select('*')
    .eq('user_id', userId)
    .eq('auth_family_key', authFamilyKey)
    .eq('primary_domain', primaryDomain)
    .single()

  if (existing) return mapPresence(existing)

  const { data: created } = await supabase
    .from('identity_presences')
    .insert({
      user_id: userId,
      auth_family_key: authFamilyKey,
      primary_domain: primaryDomain,
      trust_level: 'new',
      continuity_score: 0,
      risk_state: 'healthy',
      expected_reauth_window_hours: 24,
    })
    .select()
    .single()

  return mapPresence(created!)
}

/**
 * Update continuity score based on session persistence, MFA frequency, cookie reuse.
 */
export async function updateContinuityScore(
  presenceId: string,
  factors: {
    sessionPersistedDays?: number
    mfaRequested?: boolean
    cookiesReused?: boolean
    ipChanged?: boolean
    captchaFrequency?: number
  }
): Promise<IdentityPresence> {
  const supabase = await createClient()
  const { data: presence } = await supabase
    .from('identity_presences')
    .select('*')
    .eq('id', presenceId)
    .single()

  if (!presence) throw new Error(`Presence ${presenceId} not found`)

  let continuityScore = parseFloat((presence as any).continuity_score ?? 0)

  if (factors.sessionPersistedDays && factors.sessionPersistedDays > 0) {
    continuityScore = Math.min(1, continuityScore + factors.sessionPersistedDays * 0.01)
  }
  if (factors.cookiesReused) {
    continuityScore = Math.min(1, continuityScore + 0.02)
  }
  if (factors.mfaRequested) {
    continuityScore = Math.max(0, continuityScore - 0.01)
  }
  if (factors.ipChanged) {
    continuityScore = Math.max(0, continuityScore - 0.02)
  }
  if (factors.captchaFrequency && factors.captchaFrequency > 0.3) {
    continuityScore = Math.max(0, continuityScore - 0.03)
  }

  const { data: updated } = await supabase
    .from('identity_presences')
    .update({
      continuity_score: continuityScore,
      updated_at: new Date().toISOString(),
    })
    .eq('id', presenceId)
    .select()
    .single()

  return mapPresence(updated!)
}

/**
 * Update expected reauth window based on observed patterns.
 */
export async function updateExpectedReauthWindow(
  presenceId: string,
  observedHours: number
): Promise<void> {
  const supabase = await createClient()
  const { data: presence } = await supabase
    .from('identity_presences')
    .select('expected_reauth_window_hours')
    .eq('id', presenceId)
    .single()

  if (!presence) return

  const current = (presence as any).expected_reauth_window_hours ?? 24
  const updated = Math.round(current * 0.9 + observedHours * 0.1)

  await supabase
    .from('identity_presences')
    .update({
      expected_reauth_window_hours: updated,
      updated_at: new Date().toISOString(),
    })
    .eq('id', presenceId)
}

function mapPresence(row: any): IdentityPresence {
  return {
    id: row.id,
    userId: row.user_id,
    authFamilyKey: row.auth_family_key,
    primaryDomain: row.primary_domain,
    trustLevel: row.trust_level,
    lastValidatedAt: new Date(row.last_validated_at),
    lastChallengeAt: row.last_challenge_at ? new Date(row.last_challenge_at) : undefined,
    continuityScore: parseFloat(row.continuity_score ?? 0),
    expectedReauthWindowHours: row.expected_reauth_window_hours,
    riskState: row.risk_state,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}
