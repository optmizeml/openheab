/**
 * ExecutionOS v2.3 — Clearing latency metrics. Enterprise SLA p95 < 500ms. No raw org in public.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

function currentMonthKey(): string {
  const d = new Date()
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

export async function recordClearingLatency(
  supabase: SupabaseClient,
  organizationId: string,
  latencyMs: number
): Promise<void> {
  const month = currentMonthKey()
  const { data: row } = await supabase
    .from('clearing_latency_metrics')
    .select('avg_latency_ms, p95_latency_ms, sample_count')
    .eq('organization_id', organizationId)
    .eq('month', month)
    .maybeSingle()

  const count = (row?.sample_count ?? 0) + 1
  const prevAvg = Number(row?.avg_latency_ms ?? 0)
  const avg_latency_ms = prevAvg + (latencyMs - prevAvg) / count
  const p95_latency_ms = row?.p95_latency_ms != null ? Math.max(Number(row.p95_latency_ms), latencyMs) * 0.95 + latencyMs * 0.05 : latencyMs

  try {
    await supabase
      .from('clearing_latency_metrics')
      .upsert(
        {
          organization_id: organizationId,
          month,
          avg_latency_ms,
          p95_latency_ms,
          sample_count: count,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'organization_id,month' }
      )
  } catch {}
}

export async function getClearingLatency(
  supabase: SupabaseClient,
  organizationId: string
): Promise<{ avg_latency_ms: number; p95_latency_ms: number }> {
  const month = currentMonthKey()
  const { data } = await supabase
    .from('clearing_latency_metrics')
    .select('avg_latency_ms, p95_latency_ms')
    .eq('organization_id', organizationId)
    .eq('month', month)
    .maybeSingle()

  return {
    avg_latency_ms: Number(data?.avg_latency_ms ?? 0),
    p95_latency_ms: Number(data?.p95_latency_ms ?? 0),
  }
}
