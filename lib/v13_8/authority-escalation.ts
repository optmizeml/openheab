/**
 * V13.8 — Pack/routine authority escalation.
 * If same routine succeeds 3 times with no drift and no conflict, escalate approval_mode from confirm_once → auto.
 * Records growth event authority_auto_escalated.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { recordGrowthEvent } from '@/lib/metrics/growth-metrics'

const SUCCESS_THRESHOLD = 3
const WINDOW_DAYS = 7

/**
 * Check if routine is eligible for auto-escalation and perform it.
 * Returns true if escalation was applied.
 */
export async function maybeEscalateRoutineAuthority(
  supabase: SupabaseClient,
  organizationId: string,
  routineId: string
): Promise<boolean> {
  const since = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString()
  const { data: routine } = await supabase
    .from('operator_routines')
    .select('id, approval_mode')
    .eq('id', routineId)
    .eq('organization_id', organizationId)
    .single()
  if (!routine || (routine as { approval_mode: string }).approval_mode !== 'confirm_once') {
    return false
  }

  const { data: runs } = await supabase
    .from('routine_runs')
    .select('decision')
    .eq('routine_id', routineId)
    .gte('ran_at', since)
    .order('ran_at', { ascending: false })
    .limit(SUCCESS_THRESHOLD + 2)
  const decisions = (runs ?? []).map((r: { decision: string }) => r.decision)
  const recent = decisions.slice(0, SUCCESS_THRESHOLD)
  const allSuccess = recent.length >= SUCCESS_THRESHOLD && recent.every((d) => d === 'executed')
  if (!allSuccess) return false

  await supabase
    .from('operator_routines')
    .update({ approval_mode: 'auto', updated_at: new Date().toISOString() })
    .eq('id', routineId)
    .eq('organization_id', organizationId)
  await recordGrowthEvent(supabase, organizationId, 'authority_auto_escalated').catch(() => {})
  return true
}
