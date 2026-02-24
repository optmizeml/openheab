/**
 * NPE — Self-propagation: when workflow is required+gateMode for >=80% of orgs over 14 days,
 * set default_gate_mode=true and default_required=true on verified_workflows.
 */

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const REQUIRED_PCT = 0.8
const WINDOW_DAYS = 14

export async function GET() {
  const supabase = await createClient()
  const since = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString()

  const { data: statusRows } = await supabase
    .from('workflow_compliance_status')
    .select('system, workflow_name, required, gate_mode')
    .gte('last_seen_at', since)

  const byWorkflow = new Map<string, { required: number; gate: number; total: number }>()
  for (const row of statusRows ?? []) {
    const r = row as any
    const key = `${r.system}:${r.workflow_name}`
    const cur = byWorkflow.get(key) ?? { required: 0, gate: 0, total: 0 }
    cur.total += 1
    if (r.required) cur.required += 1
    if (r.gate_mode) cur.gate += 1
    byWorkflow.set(key, cur)
  }

  let updated = 0
  for (const [key, counts] of byWorkflow) {
    if (counts.total < 5) continue
    const pctRequired = counts.required / counts.total
    const pctGate = counts.gate / counts.total
    if (pctRequired >= REQUIRED_PCT && pctGate >= REQUIRED_PCT) {
      const [system_name, workflow_name] = key.split(':')
      const { error } = await supabase
        .from('verified_workflows')
        .update({
          default_gate_mode: true,
          default_required: true,
          updated_at: new Date().toISOString(),
        })
        .eq('system_name', system_name)
        .eq('workflow_name', workflow_name)
      if (!error) updated++
    }
  }

  return NextResponse.json({ workflows_evaluated: byWorkflow.size, defaults_updated: updated })
}
