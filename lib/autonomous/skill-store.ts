/**
 * OPERATOR LEARNING BRAIN — Skill Store
 * Upsert skill with versioning and merge logic (top N by success weight).
 */

import { createClient } from '@/lib/supabase/server'
import type { SkillBundle, OperatorSkill, OperatorSkillScope, ElementTarget } from './types'
import type { LearningBundle } from './learning-extractor'
import { compileSkill } from './skill-compiler'

const TOP_ENTRY_URLS = 10
const TOP_NAV_PATTERNS = 20
const TOP_TARGETS_PER_ACTION = 25
const SHADOW_SAMPLE_THRESHOLD = 3
const RELIABILITY_THRESHOLD_FOR_ACTIVE = 0.6

export interface UpsertSkillInput {
  scope: OperatorSkillScope
  authFamilyKey: string
  goalType: string
  domainFingerprint: string
  userId?: string
  learningBundle: LearningBundle
}

/**
 * Upsert skill: create v1 (or shadow if sampleSize < threshold) or merge into existing active.
 */
export async function upsertSkill(input: UpsertSkillInput): Promise<OperatorSkill> {
  const supabase = await createClient()
  const skillJson = compileSkill(input.learningBundle)

  const { data: existing } = await supabase
    .from('operator_skills')
    .select('*')
    .eq('scope', input.scope)
    .eq('auth_family_key', input.authFamilyKey)
    .eq('goal_type', input.goalType)
    .eq('domain_fingerprint', input.domainFingerprint)
    .in('status', ['active', 'shadow'])
    .order('version', { ascending: false })
    .limit(1)
    .single()

  if (existing) {
    const merged = mergeSkillBundle(mapSkill(existing).skillJson, skillJson)
    const version = (existing as any).version + 1
    const sampleSize = ((existing as any).sample_size ?? 0) + 1
    const reliabilityScore = (existing as any).reliability_score ?? 0.5
    const status =
      sampleSize >= SHADOW_SAMPLE_THRESHOLD && reliabilityScore >= RELIABILITY_THRESHOLD_FOR_ACTIVE
        ? 'active'
        : (existing as any).status === 'active'
          ? 'active'
          : 'shadow'

    const { data: updated } = await supabase
      .from('operator_skills')
      .update({
        version,
        previous_version: (existing as any).version,
        previous_skill_json: (existing as any).skill_json,
        sample_size: sampleSize,
        reliability_score: reliabilityScore,
        skill_json: merged,
        status,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
      .select()
      .single()

    if (!updated) throw new Error('Failed to update operator skill')
    return mapSkill(updated)
  }

  const { data: created } = await supabase
    .from('operator_skills')
    .insert({
      user_id: input.userId ?? null,
      scope: input.scope,
      auth_family_key: input.authFamilyKey,
      domain_fingerprint: input.domainFingerprint,
      goal_type: input.goalType,
      version: 1,
      status: SHADOW_SAMPLE_THRESHOLD <= 1 ? 'active' : 'shadow',
      sample_size: 1,
      reliability_score: 0.7,
      skill_json: skillJson,
    })
    .select()
    .single()

  if (!created) throw new Error('Failed to create operator skill')
  return mapSkill(created)
}

/**
 * Merge: entryUrls top 10 by usage, nav patterns top 20 by confidence, targets top 25 by success weight, fallback reorder by success rate.
 */
function mergeSkillBundle(existing: SkillBundle, incoming: SkillBundle): SkillBundle {
  const open = {
    preferred: [...(existing.open?.preferred ?? []), ...(incoming.open?.preferred ?? [])]
      .filter((v, i, a) => a.indexOf(v) === i)
      .slice(0, TOP_ENTRY_URLS),
    alternates: [...(existing.open?.alternates ?? []), ...(incoming.open?.alternates ?? [])]
      .filter((v, i, a) => a.indexOf(v) === i)
      .slice(0, 5),
  }

  const route = {
    keywords: [...new Set([...(existing.route?.keywords ?? []), ...(incoming.route?.keywords ?? [])])].slice(0, 30),
    sections: [...new Set([...(existing.route?.sections ?? []), ...(incoming.route?.sections ?? [])])].slice(0, TOP_NAV_PATTERNS),
  }

  const clickTargetsByKey = new Map<string, { actionKey: string; targets: ElementTarget[] }>()
  for (const g of [existing.clickTargets ?? [], incoming.clickTargets ?? []].flat()) {
    const key = (g as any).actionKey ?? 'primary'
    const existingGroup = clickTargetsByKey.get(key)
    const targets = ([...(existingGroup?.targets ?? []), ...((g as any).targets ?? [])] as ElementTarget[])
      .sort((a: any, b: any) => (b.rankingConfidence ?? 0) - (a.rankingConfidence ?? 0))
      .slice(0, TOP_TARGETS_PER_ACTION)
    clickTargetsByKey.set(key, { actionKey: key, targets })
  }
  const clickTargets = [...clickTargetsByKey.values()]

  const recovery = (incoming.recovery ?? existing.recovery ?? []).length
    ? (incoming.recovery ?? existing.recovery ?? [])
    : (existing.recovery ?? incoming.recovery ?? [])

  return {
    open,
    route,
    clickTargets,
    formPatterns: incoming.formPatterns?.length ? incoming.formPatterns : (existing.formPatterns ?? []),
    verification: incoming.verification ?? existing.verification,
    recovery,
    safety: incoming.safety ?? existing.safety,
  }
}

export async function getSkillById(skillId: string): Promise<OperatorSkill | null> {
  const supabase = await createClient()
  const { data } = await supabase.from('operator_skills').select('*').eq('id', skillId).single()
  return data ? mapSkill(data) : null
}

export async function resolveSkillForRun(
  userId: string | undefined,
  authFamilyKey: string,
  goalType: string,
  domainFingerprint: string,
  domainTier: 'good' | 'degraded' | 'unstable'
): Promise<OperatorSkill | null> {
  const supabase = await createClient()
  const threshold = 0.5

  if (domainTier === 'unstable') {
    const { data } = await supabase
      .from('operator_skills')
      .select('*')
      .eq('scope', 'user')
      .eq('user_id', userId)
      .eq('auth_family_key', authFamilyKey)
      .eq('goal_type', goalType)
      .eq('status', 'shadow')
      .gte('reliability_score', threshold)
      .order('reliability_score', { ascending: false })
      .limit(1)
      .single()
    return data ? mapSkill(data) : null
  }

  const { data } = await supabase
    .from('operator_skills')
    .select('*')
    .in('scope', ['user', 'org', 'global'])
    .eq('auth_family_key', authFamilyKey)
    .eq('goal_type', goalType)
    .eq('status', 'active')
    .gte('reliability_score', threshold)
    .order('reliability_score', { ascending: false })
    .limit(1)
    .single()

  if (data && userId && (data as any).scope === 'user' && (data as any).user_id !== userId) return null
  return data ? mapSkill(data) : null
}

function mapSkill(row: any): OperatorSkill {
  return {
    id: row.id,
    userId: row.user_id,
    scope: row.scope,
    authFamilyKey: row.auth_family_key,
    domainFingerprint: row.domain_fingerprint,
    goalType: row.goal_type,
    version: row.version,
    status: row.status,
    reliabilityScore: parseFloat(row.reliability_score),
    sampleSize: row.sample_size ?? 0,
    lastUsedAt: row.last_used_at ? new Date(row.last_used_at) : undefined,
    skillJson: row.skill_json ?? {},
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}
