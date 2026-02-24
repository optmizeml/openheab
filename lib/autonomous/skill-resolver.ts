/**
 * OPERATOR LEARNING BRAIN — Compiler integration (skill-first resolution)
 * For stable domains: Skill (active, reliabilityScore >= threshold) > Playbook > Template.
 * For unstable: Template > Skill (shadow only) > Playbook.
 * For degraded/disabled skills: bypass skill, use template + extra verification.
 */

import { createClient } from '@/lib/supabase/server'
import { resolveSkillForRun } from './skill-store'
import type { OperatorSkill } from './types'
import { normalizeDomainToAuthFamily } from './access-engine'

export type DomainTier = 'good' | 'degraded' | 'unstable'

const RELIABILITY_GOOD = 0.6
const RELIABILITY_DEGRADED = 0.4

/**
 * Get domain tier from existing skills for this authFamilyKey + goalType (no user context needed).
 */
export async function getDomainTier(authFamilyKey: string, goalType: string): Promise<DomainTier> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('operator_skills')
    .select('status, reliability_score')
    .eq('auth_family_key', authFamilyKey)
    .eq('goal_type', goalType)
    .in('status', ['active', 'shadow', 'degraded'])
    .order('reliability_score', { ascending: false })
    .limit(1)
    .single()

  if (!data) return 'unstable'
  const status = (data as any).status
  const score = parseFloat((data as any).reliability_score ?? 0)
  if (status === 'degraded' || score < RELIABILITY_DEGRADED) return 'degraded'
  if (status === 'active' && score >= RELIABILITY_GOOD) return 'good'
  return 'unstable'
}

/**
 * Resolve skill for goal execution. Returns skill only when allowed by domain tier + thresholds.
 */
export async function resolveSkillForGoal(
  userId: string | undefined,
  goalType: string,
  domainOrInput: string | Record<string, unknown>
): Promise<{ skill: OperatorSkill | null; domainTier: DomainTier; useSkillFirst: boolean }> {
  const domain =
    typeof domainOrInput === 'string'
      ? domainOrInput
      : (domainOrInput?.domain as string) ?? (domainOrInput?.primaryDomain as string) ?? ''
  const authFamilyKey = domain ? normalizeDomainToAuthFamily(domain) : ''
  const domainFingerprint = domain ? hashDomainFingerprint(domain) : ''

  const domainTier = authFamilyKey && goalType ? await getDomainTier(authFamilyKey, goalType) : 'unstable'

  let useSkillFirst = false
  if (domainTier === 'good' || domainTier === 'degraded') {
    useSkillFirst = true
  } else if (domainTier === 'unstable') {
    useSkillFirst = false
  }

  const skill = await resolveSkillForRun(
    userId,
    authFamilyKey,
    goalType,
    domainFingerprint,
    domainTier
  )

  if (skill?.status === 'disabled' || skill?.status === 'degraded') {
    return { skill: null, domainTier, useSkillFirst: false }
  }
  if (domainTier === 'unstable' && skill?.status !== 'shadow') {
    return { skill: null, domainTier, useSkillFirst: false }
  }
  return { skill: skill ?? null, domainTier, useSkillFirst }
}

function hashDomainFingerprint(domain: string): string {
  const normalized = domain.toLowerCase().replace(/^www\./, '').trim()
  if (normalized.length === 0) return ''
  let h = 0
  for (let i = 0; i < normalized.length; i++) {
    h = (h << 5) - h + normalized.charCodeAt(i)
    h |= 0
  }
  return Math.abs(h).toString(36)
}
