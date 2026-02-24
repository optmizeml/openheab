/**
 * ExecutionOS v2.2 — Conversion triggers. Internal admin only. No user-facing upsell in API.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

const DRIFT_THRESHOLD_30D = 100
const RELIABLE_SUBJECTS_THRESHOLD = 20
const WEIGHTED_VOLUME_THRESHOLD = 1000
const RECONCILE_EVENTS_WINDOW_DAYS = 30

export interface ConversionSignals {
  high_drift_30d: boolean
  reliable_subjects_high: boolean
  weighted_volume_exceeded: boolean
  repeated_reconcile: boolean
  any_trigger: boolean
}

/**
 * Evaluate conversion triggers for an organization. Internal dashboard only.
 */
export async function evaluateConversionSignals(
  supabase: SupabaseClient,
  organizationId: string
): Promise<ConversionSignals> {
  const since = new Date()
  since.setDate(since.getDate() - 30)
  const sinceIso = since.toISOString()

  let high_drift_30d = false
  let reliable_subjects_high = false
  let weighted_volume_exceeded = false
  let repeated_reconcile = false

  const { data: usageRows } = await supabase
    .from('organization_usage')
    .select('drift_events, weighted_volume')
    .eq('organization_id', organizationId)
    .gte('month', sinceIso.slice(0, 7))

  const totalDrift = (usageRows ?? []).reduce((s, r) => s + (r.drift_events ?? 0), 0)
  if (totalDrift > DRIFT_THRESHOLD_30D) high_drift_30d = true

  const totalWeighted = (usageRows ?? []).reduce((s, r) => s + Number(r.weighted_volume ?? 0), 0)
  if (totalWeighted >= WEIGHTED_VOLUME_THRESHOLD) weighted_volume_exceeded = true

  const { count: reliableCount } = await supabase
    .from('reliance_subjects')
    .select('*', { count: 'exact', head: true })
    .eq('reliance_level', 'reliable')
  if ((reliableCount ?? 0) >= RELIABLE_SUBJECTS_THRESHOLD) reliable_subjects_high = true

  const { data: am } = await supabase
    .from('activation_metrics')
    .select('subjects_cleared_count')
    .eq('organization_id', organizationId)
    .maybeSingle()
  if ((am?.subjects_cleared_count ?? 0) >= 50) repeated_reconcile = false

  const any_trigger = high_drift_30d || reliable_subjects_high || weighted_volume_exceeded || repeated_reconcile

  return {
    high_drift_30d,
    reliable_subjects_high,
    weighted_volume_exceeded,
    repeated_reconcile,
    any_trigger,
  }
}
