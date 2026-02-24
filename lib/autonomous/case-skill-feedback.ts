/**
 * OPERATOR LEARNING BRAIN — Case -> Skill feedback loop
 * When a PersistentCase resolves (maintained), extract learning from the successful run, compile/upsert skill, annotate case.
 */

import { createClient } from '@/lib/supabase/server'
import { extractLearningFromRun } from './learning-extractor'
import { upsertSkill } from './skill-store'
import { normalizeDomainToAuthFamily } from './access-engine'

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

/**
 * After case is maintained: extract learning from run, compile/upsert skill, set skill_improved on case.
 */
export async function onCaseMaintained(runId: string, persistentCaseId: string): Promise<boolean> {
  const supabase = await createClient()
  const learning = await extractLearningFromRun(runId)
  if (!learning) return false

  const { data: caseRow } = await supabase
    .from('persistent_cases')
    .select('target_state, responsibility_id, goal_id')
    .eq('id', persistentCaseId)
    .single()
  if (!caseRow) return false

  const targetState = (caseRow as any).target_state ?? {}
  const goalType = (targetState.goalType ?? targetState.type) ?? 'custom'
  const domain = (targetState.domain ?? targetState.primaryDomain) ?? ''
  const authFamilyKey = domain ? normalizeDomainToAuthFamily(domain) : 'unknown'
  const domainFingerprint = domain ? hashDomainFingerprint(domain) : ''

  let userId: string | undefined
  if ((caseRow as any).goal_id) {
    const { data: g } = await supabase.from('goals').select('user_id').eq('id', (caseRow as any).goal_id).single()
    userId = (g as any)?.user_id
  }
  if (!userId && (caseRow as any).responsibility_id) {
    const { data: r } = await supabase.from('responsibilities').select('user_id').eq('id', (caseRow as any).responsibility_id).single()
    userId = (r as any)?.user_id
  }

  await upsertSkill({
    scope: 'user',
    authFamilyKey,
    goalType,
    domainFingerprint,
    userId,
    learningBundle: learning,
  })

  await supabase
    .from('persistent_cases')
    .update({ skill_improved: true, updated_at: new Date().toISOString() })
    .eq('id', persistentCaseId)

  if (domain && userId) {
    const { data: skillRow } = await supabase
      .from('operator_skills')
      .select('id')
      .eq('auth_family_key', authFamilyKey)
      .eq('domain_fingerprint', domainFingerprint)
      .eq('goal_type', goalType)
      .eq('user_id', userId)
      .order('last_used_at', { ascending: false })
      .limit(1)
      .single()

    if (skillRow) {
      try {
        const { buildBlueprintFromSkill } = await import('./portal-blueprint-builder')
        await buildBlueprintFromSkill(skillRow.id, runId, domain, goalType)
      } catch (e) {
        console.warn('Blueprint building failed:', e)
      }
    }
  }

  return true
}
