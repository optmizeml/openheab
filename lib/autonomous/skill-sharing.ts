/**
 * OPERATOR LEARNING BRAIN — Global Skill Sharing (privacy-safe)
 * Optional: if user allows AND skill is high reliability, strip domains -> authFamilyKey + domainFingerprint only.
 * No merchant names, no raw URLs unless generic portal patterns.
 * Stub behind feature flag for multi-tenant.
 */

import { createClient } from '@/lib/supabase/server'

const FEATURE_GLOBAL_SKILL_SHARING = process.env.ENABLE_GLOBAL_SKILL_SHARING === 'true'
const MIN_RELIABILITY_FOR_SHARE = 0.75

export interface ShareableSkillPayload {
  authFamilyKey: string
  domainFingerprint: string
  goalType: string
  version: number
  reliabilityScore: number
  sampleSize: number
  /** Generalized only: keywords, target fingerprints; no raw URLs or merchant names */
  openKeywords?: string[]
  routeKeywords?: string[]
  targetFingerprints?: unknown[]
  verificationClasses?: string[]
  recoverySteps?: string[]
}

/**
 * If user allows and skill is high reliability, produce shareable payload (no PII, no raw domains).
 */
export async function maybeShareSkillGlobally(
  skillId: string,
  userId: string,
  userAllowsSharing: boolean
): Promise<ShareableSkillPayload | null> {
  if (!FEATURE_GLOBAL_SKILL_SHARING || !userAllowsSharing) return null

  const supabase = await createClient()
  const { data: skill } = await supabase
    .from('operator_skills')
    .select('auth_family_key, domain_fingerprint, goal_type, version, reliability_score, sample_size, skill_json')
    .eq('id', skillId)
    .single()

  if (!skill || parseFloat((skill as any).reliability_score) < MIN_RELIABILITY_FOR_SHARE) return null

  const json = (skill as any).skill_json ?? {}
  return {
    authFamilyKey: (skill as any).auth_family_key,
    domainFingerprint: (skill as any).domain_fingerprint,
    goalType: (skill as any).goal_type,
    version: (skill as any).version,
    reliabilityScore: parseFloat((skill as any).reliability_score),
    sampleSize: (skill as any).sample_size ?? 0,
    routeKeywords: json.route?.keywords?.slice(0, 20),
    targetFingerprints: json.clickTargets?.flatMap((c: any) => c.targets?.map((t: any) => ({ rolePrediction: t.rolePrediction, rankingConfidence: t.rankingConfidence })) ?? []).slice(0, 50),
    verificationClasses: json.verification?.requiredIndependenceClasses,
    recoverySteps: json.recovery?.map((r: any) => r.step),
  }
}

/**
 * No-op: optionally persist shareable payload to a global pool (not implemented).
 */
export async function publishToGlobalPool(_payload: ShareableSkillPayload): Promise<void> {
  // Stub: multi-tenant global pool not implemented
}
