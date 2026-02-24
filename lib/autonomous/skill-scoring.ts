/**
 * OPERATOR LEARNING BRAIN — Skill Scoring + Degradation
 * recordSkillRun, recompute reliability (last 30 runs), penalties/upgrades, auto-degrade.
 */

import { createClient } from '@/lib/supabase/server'
import type { SkillRunResult } from './types'

const WINDOW_RUNS = 30
const WINDOW_MS = 7 * 24 * 60 * 60 * 1000 // 7 days
const DEGRADE_FAILURES_IN_WINDOW = 3
const DEGRADE_WINDOW_MS = 30 * 60 * 1000 // 30 min
const PENALTY_FALLBACK = -0.05
const PENALTY_REPAIR = -0.03
const PENALTY_SELECTOR_MISSING = -0.1
const PENALTY_BLOCKED_AUTH = -0.05
const BONUS_TWO_CLASS_VERIFY = 0.02
const BONUS_TIME_DELAYED_RECHECK = 0.02

export interface RecordSkillRunInput {
  skillId: string
  runId: string
  result: SkillRunResult
  usedFallback: boolean
  verifyClassCount: number
  durationMs?: number
  errorCode?: string
}

/**
 * Record a skill run and recompute reliabilityScore. Apply penalties/upgrades and auto-degrade if needed.
 */
export async function recordSkillRun(input: RecordSkillRunInput): Promise<void> {
  const supabase = await createClient()

  await supabase.from('skill_runs').insert({
    skill_id: input.skillId,
    run_id: input.runId,
    result: input.result,
    used_fallback: input.usedFallback,
    verify_class_count: input.verifyClassCount,
    duration_ms: input.durationMs ?? null,
    error_code: input.errorCode ?? null,
  })

  const { data: runs } = await supabase
    .from('skill_runs')
    .select('result, used_fallback, verify_class_count, error_code, created_at')
    .eq('skill_id', input.skillId)
    .order('created_at', { ascending: false })
    .limit(WINDOW_RUNS + 10)

  const windowRuns = (runs ?? []).filter((r: any) => {
    const t = new Date(r.created_at).getTime()
    return t >= Date.now() - WINDOW_MS
  }).slice(0, WINDOW_RUNS)

  let score = 0.5
  const successCount = windowRuns.filter((r: any) => r.result === 'success').length
  if (windowRuns.length > 0) score = successCount / windowRuns.length

  for (const r of windowRuns) {
    if (r.used_fallback) score += PENALTY_FALLBACK
    if (r.error_code === 'selector_missing' || r.error_code === 'repair_attempt') score += r.error_code === 'selector_missing' ? PENALTY_SELECTOR_MISSING : PENALTY_REPAIR
    if (r.error_code === 'blocked_auth' || r.error_code === 'login_wall') score += PENALTY_BLOCKED_AUTH
    if (r.verify_class_count >= 2) score += BONUS_TWO_CLASS_VERIFY
    if (r.verify_class_count >= 2 && r.result === 'success') score += BONUS_TIME_DELAYED_RECHECK
  }
  score = Math.max(0, Math.min(1, score))

  await supabase
    .from('operator_skills')
    .update({
      reliability_score: score,
      sample_size: windowRuns.length,
      last_used_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', input.skillId)

  const recentFailures = windowRuns.filter(
    (r: any) => r.result !== 'success' && new Date(r.created_at).getTime() >= Date.now() - DEGRADE_WINDOW_MS
  )
  if (recentFailures.length >= DEGRADE_FAILURES_IN_WINDOW) {
    await supabase
      .from('operator_skills')
      .update({ status: 'degraded', updated_at: new Date().toISOString() })
      .eq('id', input.skillId)
  }
}
