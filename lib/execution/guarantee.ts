/**
 * MASS LAUNCH — Execution finish guarantee (user-visible, INTERNAL only)
 * Derives "Guaranteed finish: pending | succeeded | blocked | failed | ..." from queue + result envelopes.
 */

import type { ExecutionPlane } from './plan/plan-engine'

export type GuaranteeStatus =
  | 'pending'
  | 'succeeded'
  | 'blocked_needs_reauth'
  | 'blocked_guardian'
  | 'failed'
  | 'skipped_by_contract'
  | 'manual_login_required'

export type GuaranteeType = 'state' | 'intent' | 'proactive'

export interface FinishGuarantee {
  status: GuaranteeStatus
  plane: ExecutionPlane
  executionEventId: string
  lastErrorCode?: string | null
  nextRetryAt?: string | null
  guidance?: string | null
  provider?: string | null
  actionKey?: string | null
  /** Phase 39: 'state' = execution finish; 'intent' = delegated completion (ExecutionOS responsible). */
  guarantee_type?: GuaranteeType
  /** Phase 39: When guarantee_type='intent', "ExecutionOS is responsible for completion." */
  responsibility_message?: string | null
}

/**
 * Compute finish guarantee for an execution event in an org.
 * Uses connector queue, sidecar plan requests, and observed states.
 */
export async function computeFinishGuarantee(
  supabase: Awaited<ReturnType<typeof import('@/lib/supabase/server').createClient>>,
  organizationId: string,
  executionEventId: string
): Promise<FinishGuarantee | null> {
  const eventId = executionEventId.trim()
  if (!eventId) return null

  const { data: connections } = await supabase
    .from('org_connections')
    .select('id, system_name')
    .eq('organization_id', organizationId)
  const connectionIds = (connections || []).map((c: { id: string }) => c.id)

  let connector: FinishGuarantee | null = null
  if (connectionIds.length > 0) {
    const { data: queueRows } = await supabase
      .from('connector_execution_queue')
      .select('id, connection_id, status, last_error_code, next_retry_at, detail_json, action_key')
      .eq('execution_event_id', eventId)
      .limit(1)
    const row = queueRows?.[0] as {
      connection_id: string
      status: string
      last_error_code: string | null
      next_retry_at: string | null
      detail_json: Record<string, unknown> | null
      action_key: string
    } | undefined
    if (row) {
      const conn = (connections || []).find((c: { id: string }) => c.id === row.connection_id) as { system_name: string } | undefined
      const status = mapQueueStatusToGuarantee(row.status)
      connector = {
        status,
        plane: 'connectors',
        executionEventId: eventId,
        lastErrorCode: row.last_error_code,
        nextRetryAt: row.next_retry_at,
        guidance: guidanceForStatus(status, row.last_error_code),
        provider: conn?.system_name ?? undefined,
        actionKey: row.action_key,
        guarantee_type: 'state',
      }
    }
  }

  if (connector) return connector

  const { data: planRows } = await supabase
    .from('sidecar_plan_requests')
    .select('status, resume_hint_json')
    .eq('organization_id', organizationId)
    .eq('execution_event_id', eventId)
    .limit(1)
  const planRow = planRows?.[0] as { status: string; resume_hint_json: { instruction?: string } | null } | undefined
  if (planRow) {
    const status = mapPlanStatusToGuarantee(planRow.status)
    return {
      status,
      plane: 'sidecar',
      executionEventId: eventId,
      guidance: planRow.resume_hint_json?.instruction ?? guidanceForStatus(status, null),
      guarantee_type: 'state',
    }
  }

  const { data: observedRows } = await supabase
    .from('sidecar_observed_states')
    .select('result_json')
    .eq('organization_id', organizationId)
    .eq('execution_event_id', eventId)
    .limit(1)
  const obs = observedRows?.[0] as { result_json: { outcome?: string } | null } | undefined
  if (obs?.result_json?.outcome) {
    const status = mapOutcomeToGuarantee(obs.result_json.outcome)
    return {
      status,
      plane: 'sidecar',
      executionEventId: eventId,
      guarantee_type: 'state',
    }
  }

  return null
}

/**
 * Phase 39: List pending intent guarantees for org (delegated work).
 */
export async function listIntentGuarantees(
  supabase: Awaited<ReturnType<typeof import('@/lib/supabase/server').createClient>>,
  organizationId: string,
  limit: number = 50
): Promise<FinishGuarantee[]> {
  const { data: rows } = await supabase
    .from('operational_intents')
    .select('id, subject_type, subject_fingerprint, desired_state, created_at, is_proactive')
    .eq('organization_id', organizationId)
    .eq('status', 'pending')
    .or('expires_at.is.null,expires_at.gt.' + new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(limit)
  if (!rows?.length) return []
  return (rows as { id: string; is_proactive?: boolean }[]).map((r) => ({
    status: 'pending' as GuaranteeStatus,
    plane: 'none' as ExecutionPlane,
    executionEventId: r.id,
    guarantee_type: (r.is_proactive ? 'proactive' : 'intent') as GuaranteeType,
    responsibility_message: r.is_proactive
      ? 'System is monitoring this process automatically.'
      : 'ExecutionOS is responsible for completion.',
  }))
}

function mapQueueStatusToGuarantee(status: string): GuaranteeStatus {
  switch (status) {
    case 'queued':
    case 'running':
      return 'pending'
    case 'succeeded':
      return 'succeeded'
    case 'blocked_needs_reauth':
      return 'blocked_needs_reauth'
    case 'blocked_guardian':
      return 'blocked_guardian'
    case 'skipped_by_contract':
      return 'skipped_by_contract'
    case 'failed':
      return 'failed'
    default:
      return 'pending'
  }
}

function mapPlanStatusToGuarantee(status: string): GuaranteeStatus {
  switch (status) {
    case 'pending':
    case 'running':
      return 'pending'
    case 'completed':
      return 'succeeded'
    case 'manual_login_required':
      return 'manual_login_required'
    case 'skipped_by_contract':
      return 'skipped_by_contract'
    case 'failed':
      return 'failed'
    default:
      return 'pending'
  }
}

function mapOutcomeToGuarantee(outcome: string): GuaranteeStatus {
  switch (outcome) {
    case 'succeeded':
      return 'succeeded'
    case 'failed':
      return 'failed'
    case 'blocked_needs_reauth':
      return 'blocked_needs_reauth'
    case 'blocked_guardian':
      return 'blocked_guardian'
    case 'skipped_by_contract':
      return 'skipped_by_contract'
    case 'manual_login_required':
      return 'manual_login_required'
    default:
      return 'pending'
  }
}

/**
 * List recent guarantees for an org (for dashboard).
 */
export async function listExecutionGuarantees(
  supabase: Awaited<ReturnType<typeof import('@/lib/supabase/server').createClient>>,
  organizationId: string,
  since: string
): Promise<FinishGuarantee[]> {
  const connectionIds = (
    await supabase.from('org_connections').select('id').eq('organization_id', organizationId)
  ).data?.map((c: { id: string }) => c.id) ?? []

  const eventIds = new Set<string>()
  if (connectionIds.length > 0) {
    const { data: queueRows } = await supabase
      .from('connector_execution_queue')
      .select('execution_event_id')
      .in('connection_id', connectionIds)
      .gte('created_at', since)
      .not('execution_event_id', 'is', null)
    for (const r of queueRows || []) {
      const eid = (r as { execution_event_id: string | null }).execution_event_id
      if (eid) eventIds.add(eid)
    }
  }
  const { data: planRows } = await supabase
    .from('sidecar_plan_requests')
    .select('execution_event_id')
    .eq('organization_id', organizationId)
    .gte('created_at', since)
    .not('execution_event_id', 'is', null)
  for (const r of planRows || []) {
    const eid = (r as { execution_event_id: string | null }).execution_event_id
    if (eid) eventIds.add(eid)
  }

  const guarantees: FinishGuarantee[] = []
  for (const eid of Array.from(eventIds).slice(0, 100)) {
    const g = await computeFinishGuarantee(supabase, organizationId, eid)
    if (g) guarantees.push(g)
  }
  return guarantees
}

function guidanceForStatus(status: GuaranteeStatus, lastErrorCode: string | null): string {
  switch (status) {
    case 'blocked_needs_reauth':
      return 'Reconnect the provider to finish pending items.'
    case 'blocked_guardian':
      return 'Execution blocked by guardian. Resume when mode is normal.'
    case 'manual_login_required':
      return 'Login required. Execution paused.'
    case 'skipped_by_contract':
      return 'This action is not allowed under protocol safety rules.'
    case 'failed':
      return lastErrorCode ? `Last error: ${lastErrorCode.slice(0, 100)}` : 'Execution failed.'
    case 'pending':
      return 'Will finish automatically.'
    default:
      return ''
  }
}
