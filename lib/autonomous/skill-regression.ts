/**
 * OPERATOR LEARNING BRAIN — Regression Detection + Rollback
 * Compare last 10 runs vs baseline; if drop > 25% or selector/nav spikes => rollback.
 */

import { createClient } from '@/lib/supabase/server'

const RECENT_RUNS = 10
const BASELINE_RUNS = 30
const DROP_THRESHOLD = 0.25

export interface RegressionResult {
  detected: boolean
  reason?: string
  rollbackToVersion?: number
}

/**
 * Detect regression for a skill. If detected: create skill_regressions row, set previous version active, latest disabled.
 */
export async function detectRegression(skillId: string): Promise<RegressionResult> {
  const supabase = await createClient()

  const { data: skill } = await supabase
    .from('operator_skills')
    .select('id, version, reliability_score, status')
    .eq('id', skillId)
    .single()
  if (!skill || (skill as any).status === 'disabled') return { detected: false }

  const { data: runs } = await supabase
    .from('skill_runs')
    .select('result, error_code, created_at')
    .eq('skill_id', skillId)
    .order('created_at', { ascending: false })
    .limit(BASELINE_RUNS + RECENT_RUNS)

  const allRuns = runs ?? []
  const recent = allRuns.slice(0, RECENT_RUNS)
  const baseline = allRuns.slice(RECENT_RUNS, RECENT_RUNS + BASELINE_RUNS)

  if (recent.length < 3 || baseline.length < 5) return { detected: false }

  const recentSuccessRate = recent.filter((r: any) => r.result === 'success').length / recent.length
  const baselineSuccessRate = baseline.filter((r: any) => r.result === 'success').length / baseline.length
  const rateDrop = baselineSuccessRate - recentSuccessRate

  const recentSelectorMissing = recent.filter((r: any) => r.error_code === 'selector_missing').length
  const baselineSelectorMissing = baseline.filter((r: any) => r.error_code === 'selector_missing').length
  const selectorSpike = recentSelectorMissing > baselineSelectorMissing + 2

  const recentNavFailed = recent.filter((r: any) => r.error_code === 'navigation_failed').length
  const baselineNavFailed = baseline.filter((r: any) => r.error_code === 'navigation_failed').length
  const navSpike = recentNavFailed > baselineNavFailed + 2

  let reason: string | undefined
  if (rateDrop >= DROP_THRESHOLD) reason = `Success rate drop ${(rateDrop * 100).toFixed(0)}% (recent ${(recentSuccessRate * 100).toFixed(0)}% vs baseline ${(baselineSuccessRate * 100).toFixed(0)}%)`
  if (selectorSpike) reason = (reason ?? '') + '; selector_missing spike'
  if (navSpike) reason = (reason ?? '') + '; navigation_failed spike'
  if (!reason) return { detected: false }

  const currentVersion = (skill as any).version
  const rollbackToVersion = Math.max(1, currentVersion - 1)

  const { data: skillRow } = await supabase
    .from('operator_skills')
    .select('previous_skill_json, previous_version')
    .eq('id', skillId)
    .single()

  await supabase.from('skill_regressions').insert({
    skill_id: skillId,
    reason,
    rollback_to_version: rollbackToVersion,
    notes: 'Auto-rollback from detectRegression',
  })

  const prevJson = (skillRow as any)?.previous_skill_json
  const prevVer = (skillRow as any)?.previous_version
  if (prevJson != null && prevVer != null && prevVer >= 1) {
    await supabase
      .from('operator_skills')
      .update({
        status: 'active',
        skill_json: prevJson,
        version: prevVer,
        previous_skill_json: null,
        previous_version: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', skillId)
  } else {
    await supabase
      .from('operator_skills')
      .update({ status: 'disabled', updated_at: new Date().toISOString() })
      .eq('id', skillId)
  }

  return { detected: true, reason, rollbackToVersion }
}
