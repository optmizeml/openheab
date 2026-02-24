/**
 * ZERO-TOUCH IDENTITY & ACCESS CONTINUITY — PART 8: Integration with Skill System
 * Skills include accessHints. Presence system updates skill reliability. Skill reliability updates presence renewal timing.
 */

import { createClient } from '@/lib/supabase/server'
import type { IdentityPresence, OperatorSkill } from './types'
import { getDomainTier } from './skill-resolver'
import { scheduleRenewalWindow } from './session-renewal'

/**
 * Update presence renewal timing based on skill reliability.
 */
export async function updatePresenceFromSkill(
  presenceId: string,
  skill: OperatorSkill
): Promise<void> {
  const supabase = await createClient()
  const { data: presence } = await supabase
    .from('identity_presences')
    .select('*')
    .eq('id', presenceId)
    .single()

  if (!presence) return

  const skillReliability = skill.reliabilityScore
  const accessHints = skill.skillJson.accessHints

  let expectedReauthWindowHours = (presence as any).expected_reauth_window_hours ?? 24
  if (skillReliability >= 0.8) {
    expectedReauthWindowHours = Math.min(168, expectedReauthWindowHours * 1.2)
  } else if (skillReliability < 0.5) {
    expectedReauthWindowHours = Math.max(12, expectedReauthWindowHours * 0.8)
  }

  const challengeLikelihood = accessHints?.challengeLikelihood ?? 0.1
  let continuityScore = parseFloat((presence as any).continuity_score ?? 0)
  if (challengeLikelihood < 0.2 && skillReliability >= 0.7) {
    continuityScore = Math.min(1, continuityScore + 0.01)
  }

  await supabase
    .from('identity_presences')
    .update({
      expected_reauth_window_hours: expectedReauthWindowHours,
      continuity_score: continuityScore,
      updated_at: new Date().toISOString(),
    })
    .eq('id', presenceId)

  const updatedPresence = mapPresence({ ...presence, expected_reauth_window_hours: expectedReauthWindowHours, continuity_score: continuityScore })
  await scheduleRenewalWindow(updatedPresence)
}

/**
 * Update skill reliability based on presence health.
 */
export async function updateSkillFromPresence(
  skillId: string,
  presence: IdentityPresence
): Promise<void> {
  const supabase = await createClient()
  const { data: skill } = await supabase
    .from('operator_skills')
    .select('reliability_score')
    .eq('id', skillId)
    .single()

  if (!skill) return

  const currentReliability = parseFloat((skill as any).reliability_score ?? 0.5)
  const presenceHealth = presence.continuityScore
  const riskState = presence.riskState

  let newReliability = currentReliability
  if (presenceHealth >= 0.8 && riskState === 'healthy') {
    newReliability = Math.min(1, currentReliability + 0.01)
  } else if (presenceHealth < 0.4 || riskState === 'fragile') {
    newReliability = Math.max(0, currentReliability - 0.02)
  }

  await supabase
    .from('operator_skills')
    .update({
      reliability_score: newReliability,
      updated_at: new Date().toISOString(),
    })
    .eq('id', skillId)
}

/**
 * Get access hints from skill for presence renewal.
 */
export async function getAccessHintsForPresence(
  presence: IdentityPresence
): Promise<{ bestEntryPages: string[]; safeRefreshActions: string[]; challengeLikelihood: number } | null> {
  const supabase = await createClient()
  const { data: skill } = await supabase
    .from('operator_skills')
    .select('skill_json')
    .eq('auth_family_key', presence.authFamilyKey)
    .in('status', ['active', 'shadow'])
    .order('reliability_score', { ascending: false })
    .limit(1)
    .single()

  if (!skill) return null

  const accessHints = (skill as any).skill_json?.accessHints
  return accessHints ?? null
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
