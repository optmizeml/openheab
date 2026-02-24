/**
 * INTERNAL_CONTROL — Execution metrics rollup (no secrets, no PII).
 * GET /api/metrics/execution
 */

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS: RouteClassification = 'INTERNAL_CONTROL'
export const dynamic = 'force-dynamic'

const EXECUTION_METRIC_NAMES = [
  'execution_connector_ok_7d',
  'execution_connector_fail_7d',
  'execution_sidecar_ok_7d',
  'execution_sidecar_fail_7d',
  'execution_sidecar_manual_login_7d',
  'execution_runtime_ok_7d',
  'execution_runtime_fail_7d',
  'repairs_enqueued_7d',
  'repairs_succeeded_7d',
  'repairs_blocked_by_contract_7d',
]

export async function GET() {
  try {
    const supabase = await createClient()
    const windowStart = new Date()
    windowStart.setUTCDate(windowStart.getUTCDate() - 7)
    windowStart.setUTCHours(0, 0, 0, 0)

    const { data: rows } = await supabase
      .from('protocol_metrics')
      .select('metric_name, metric_value')
      .in('metric_name', EXECUTION_METRIC_NAMES)
      .gte('window_start', windowStart.toISOString())

    const rollup: Record<string, number> = {}
    for (const name of EXECUTION_METRIC_NAMES) {
      rollup[name] = 0
    }
    for (const row of rows || []) {
      const r = row as { metric_name: string; metric_value: number }
      rollup[r.metric_name] = (rollup[r.metric_name] ?? 0) + Number(r.metric_value)
    }

    return NextResponse.json({
      window: '7d',
      since: windowStart.toISOString(),
      metrics: rollup,
    })
  } catch (e) {
    console.error('[Metrics] execution failed', e)
    return NextResponse.json(
      { error: 'Failed to compute execution metrics' },
      { status: 500 }
    )
  }
}
