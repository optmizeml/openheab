/**
 * ZERO-TOUCH IDENTITY & ACCESS CONTINUITY — PART 6: Access Health Feedback Loop
 * Every run updates identity presence health. Fragile → increase verification strictness. Healthy → faster execution.
 */

import { createClient } from '@/lib/supabase/server'
import type { IdentityPresence, RiskState, TrustLevel } from './types'

const CONTINUITY_INCREASE_SEAMLESS = 0.02
const CONTINUITY_DECREASE_LOGIN = -0.05
const CONTINUITY_DECREASE_CAPTCHA = -0.03
const CONTINUITY_DECREASE_MFA = -0.01

/**
 * Update presence health based on run result.
 */
export async function updatePresenceHealth(
  presenceId: string,
  runResult: {
    loginRequired?: boolean
    captchaTriggered?: boolean
    mfaRequired?: boolean
    seamless?: boolean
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
  let riskState: RiskState = (presence as any).risk_state ?? 'healthy'
  let trustLevel: TrustLevel = (presence as any).trust_level ?? 'new'

  if (runResult.seamless) {
    continuityScore = Math.min(1, continuityScore + CONTINUITY_INCREASE_SEAMLESS)
    if (riskState === 'fragile') riskState = 'aging'
    else if (riskState === 'aging' && continuityScore > 0.7) riskState = 'healthy'
  } else if (runResult.loginRequired) {
    continuityScore = Math.max(0, continuityScore + CONTINUITY_DECREASE_LOGIN)
    riskState = 'fragile'
  } else if (runResult.captchaTriggered) {
    continuityScore = Math.max(0, continuityScore + CONTINUITY_DECREASE_CAPTCHA)
    if (riskState === 'healthy') riskState = 'aging'
  } else if (runResult.mfaRequired) {
    continuityScore = Math.max(0, continuityScore + CONTINUITY_DECREASE_MFA)
  }

  if (continuityScore >= 0.8 && trustLevel !== 'critical') {
    trustLevel = continuityScore >= 0.9 ? 'critical' : 'trusted'
  } else if (continuityScore < 0.5 && trustLevel !== 'new') {
    trustLevel = continuityScore < 0.3 ? 'new' : 'warming'
  }

  const { data: updated } = await supabase
    .from('identity_presences')
    .update({
      continuity_score: continuityScore,
      risk_state: riskState,
      trust_level: trustLevel,
      last_validated_at: runResult.seamless ? new Date().toISOString() : (presence as any).last_validated_at,
      last_challenge_at: runResult.mfaRequired || runResult.captchaTriggered ? new Date().toISOString() : (presence as any).last_challenge_at,
      updated_at: new Date().toISOString(),
    })
    .eq('id', presenceId)
    .select()
    .single()

  return mapPresence(updated!)
}

/**
 * If fragile: increase verification strictness, prefer re-verification before actions.
 */
export async function shouldUseStrictVerification(presenceId: string): Promise<boolean> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('identity_presences')
    .select('risk_state, continuity_score')
    .eq('id', presenceId)
    .single()

  if (!data) return false
  const riskState = (data as any).risk_state
  const continuityScore = parseFloat((data as any).continuity_score ?? 0)

  return riskState === 'fragile' || riskState === 'broken' || continuityScore < 0.4
}

/**
 * If healthy: allow faster execution path.
 */
export async function canUseFastPath(presenceId: string): Promise<boolean> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('identity_presences')
    .select('risk_state, continuity_score, trust_level')
    .eq('id', presenceId)
    .single()

  if (!data) return false
  const riskState = (data as any).risk_state
  const continuityScore = parseFloat((data as any).continuity_score ?? 0)
  const trustLevel = (data as any).trust_level

  return (
    riskState === 'healthy' &&
    continuityScore >= 0.7 &&
    (trustLevel === 'trusted' || trustLevel === 'critical')
  )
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
