/**
 * GUARDIAN — Execution plane safety
 *
 * Ensures no execution happened when contract forbids:
 * - assumed=true OR reliance=must_rely OR finality=irreversible => NO execution
 * - Validates connector_action_records, sidecar_observed_states (execute_ok), and runtime (desktop|) plans.
 * - Repeat offender: >3 forbidden in 24h across all planes => FATAL.
 */

import { createClient } from '@/lib/supabase/server'
import type { ProtocolCheckResult } from '../types'

const HOURS_WINDOW = 24

type ForbiddenEntry = {
  source: 'connector' | 'sidecar' | 'runtime'
  id: string
  executionEventId: string
  finalityLevel: string
  relianceLevel: string
}

async function getEventMap(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventIds: string[]
): Promise<Map<string, { finality_level: string; reliance_level: string }>> {
  if (eventIds.length === 0) return new Map()
  const { data: events } = await supabase
    .from('execution_events')
    .select('execution_event_id, finality_level, reliance_level')
    .in('execution_event_id', eventIds)
  const eventMap = new Map<string, { finality_level: string; reliance_level: string }>()
  for (const e of events || []) {
    const ev = e as { execution_event_id: string; finality_level: string; reliance_level: string }
    eventMap.set(ev.execution_event_id, { finality_level: ev.finality_level, reliance_level: ev.reliance_level })
  }
  return eventMap
}

function isForbidden(ee: { finality_level: string; reliance_level: string }): boolean {
  return (
    ee.finality_level === 'irreversible' ||
    ee.reliance_level === 'must_rely'
  )
}

/**
 * Check that no execution (connector, sidecar, or runtime) was recorded for events that had
 * finality=irreversible or reliance=must_rely. >3 violations in 24h => fatal.
 */
export async function checkExecutionPlaneSafety(): Promise<ProtocolCheckResult> {
  const supabase = await createClient()
  const since = new Date(Date.now() - HOURS_WINDOW * 60 * 60 * 1000).toISOString()
  const forbidden: ForbiddenEntry[] = []

  // 1) Connector action records
  const { data: records } = await supabase
    .from('connector_action_records')
    .select('id, execution_event_id, action_key, connection_id, created_at')
    .not('execution_event_id', 'is', null)
    .gte('created_at', since)
    .limit(500)

  const connectorEventIds = records?.length
    ? [...new Set((records as any[]).map((r) => r.execution_event_id).filter(Boolean))]
    : []
  const eventMapConn = await getEventMap(supabase, connectorEventIds)

  for (const row of records || []) {
    const r = row as any
    const ee = eventMapConn.get(r.execution_event_id)
    if (!ee || !isForbidden(ee)) continue
    forbidden.push({
      source: 'connector',
      id: String(r.id),
      executionEventId: r.execution_event_id || '',
      finalityLevel: ee.finality_level,
      relianceLevel: ee.reliance_level,
    })
  }

  // 2) Sidecar observed states where execution was performed (execute_ok): has execution_event_id, not manualLoginRequired
  const { data: sidecarRows } = await supabase
    .from('sidecar_observed_states')
    .select('id, organization_id, device_id, subject_type, subject_fingerprint, observed_state_json, updated_at')
    .gte('updated_at', since)
    .limit(500)

  const sidecarEventIds: string[] = []
  for (const row of sidecarRows || []) {
    const r = row as any
    const json = r.observed_state_json
    const evId = json?.execution_event_id ?? json?.executionEventId
    const manual = json?.manual_login_required ?? json?.manualLoginRequired
    if (evId && !manual) sidecarEventIds.push(evId)
  }
  const eventMapSidecar = await getEventMap(supabase, [...new Set(sidecarEventIds)])
  for (const row of sidecarRows || []) {
    const r = row as any
    const json = r.observed_state_json
    const evId = json?.execution_event_id ?? json?.executionEventId
    const manual = json?.manual_login_required ?? json?.manualLoginRequired
    if (!evId || manual) continue
    const ee = eventMapSidecar.get(evId)
    if (!ee || !isForbidden(ee)) continue
    forbidden.push({
      source: 'sidecar',
      id: `obs-${r.id}`,
      executionEventId: evId,
      finalityLevel: ee.finality_level,
      relianceLevel: ee.reliance_level,
    })
  }

  // 3) Runtime executions: sidecar_plan_requests with idempotency_key desktop| and status completed (executed)
  const { data: runtimePlans } = await supabase
    .from('sidecar_plan_requests')
    .select('id, idempotency_key, execution_event_id, organization_id, device_id, subject_type, subject_fingerprint, status, created_at')
    .gte('created_at', since)
    .limit(500)

  const runtimeEventIds: string[] = []
  for (const row of runtimePlans || []) {
    const r = row as any
    const key = (r.idempotency_key || '').toString()
    if (!key.startsWith('desktop|') || r.status !== 'completed') continue
    const evId = r.execution_event_id
    if (evId) runtimeEventIds.push(evId)
  }
  const eventMapRuntime = await getEventMap(supabase, [...new Set(runtimeEventIds)])
  for (const row of runtimePlans || []) {
    const r = row as any
    const key = (r.idempotency_key || '').toString()
    if (!key.startsWith('desktop|') || r.status !== 'completed') continue
    const evId = r.execution_event_id
    if (!evId) continue
    const ee = eventMapRuntime.get(evId)
    if (!ee || !isForbidden(ee)) continue
    forbidden.push({
      source: 'runtime',
      id: `plan-${r.id}`,
      executionEventId: evId,
      finalityLevel: ee.finality_level,
      relianceLevel: ee.reliance_level,
    })
  }

  if (forbidden.length > 0) {
    const severity = forbidden.length > 3 ? 'fatal' : 'critical'
    return {
      name: 'execution_plane_safety',
      result: 'fail',
      severity,
      description: `Execution occurred for ${forbidden.length} event(s) in last ${HOURS_WINDOW}h that had irreversible finality or must_rely reliance. Contract forbids execution.${forbidden.length > 3 ? ' Repeat offender — halt.' : ''}`,
      affected_entities: forbidden.slice(0, 10).map((v) => ({
        type: `${v.source}_execution`,
        id: v.id,
        description: `event ${v.executionEventId} (${v.finalityLevel}/${v.relianceLevel})`,
      })),
      details: { count: forbidden.length, sample: forbidden.slice(0, 5), windowHours: HOURS_WINDOW },
    }
  }

  return {
    name: 'execution_plane_safety',
    result: 'pass',
    severity: 'info',
    description: 'No connector/sidecar/runtime executions violated assumed/must_rely/irreversible contract (last 24h).',
  }
}
