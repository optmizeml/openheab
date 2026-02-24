/**
 * Temporal prediction reliability per counterparty.
 * expected_events vs realized_events => accuracy.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export interface ReliabilityRow {
  counterparty: string
  expected_events: number
  realized_events: number
  accuracy: number
  window_start: string
  label?: string
}

/**
 * Get temporal accuracy for org's counterparties.
 * If accuracy > 0.97: label "Operational timing stable".
 */
export async function listReliability(
  supabase: SupabaseClient,
  organizationId: string
): Promise<ReliabilityRow[]> {
  const windowStart = new Date()
  windowStart.setUTCHours(0, 0, 0, 0)
  const dayStr = windowStart.toISOString().slice(0, 10)

  const { data: rows } = await supabase
    .from('network_temporal_accuracy')
    .select('counterparty, expected_events, realized_events, accuracy, window_start')
    .eq('org_id', organizationId)
    .gte('window_start', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10))
    .order('accuracy', { ascending: false })

  return (rows || []).map((r: any) => ({
    counterparty: r.counterparty,
    expected_events: r.expected_events ?? 0,
    realized_events: r.realized_events ?? 0,
    accuracy: Number(r.accuracy ?? 0),
    window_start: r.window_start,
    label: Number(r.accuracy) > 0.97 ? 'Operational timing stable' : undefined,
  }))
}

/**
 * Upsert temporal accuracy for a counterparty (call from cron or when recording events).
 */
export async function upsertTemporalAccuracy(
  supabase: SupabaseClient,
  params: {
    orgId: string
    counterparty: string
    expectedEvents: number
    realizedEvents: number
  }
): Promise<void> {
  const dayStr = new Date().toISOString().slice(0, 10)
  const accuracy =
    params.expectedEvents <= 0 ? 1 : Math.min(1, params.realizedEvents / params.expectedEvents)
  await supabase.from('network_temporal_accuracy').upsert(
    {
      org_id: params.orgId,
      counterparty: params.counterparty,
      expected_events: params.expectedEvents,
      realized_events: params.realizedEvents,
      accuracy,
      window_start: dayStr,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'org_id,counterparty,window_start' }
  )

  try {
    const { updateBehaviorMode } = await import('./behavior-modes')
    await updateBehaviorMode(supabase, params.orgId, params.counterparty)
  } catch {
    // Best-effort
  }
}
