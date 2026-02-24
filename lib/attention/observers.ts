/**
 * Ambient Attention Engine — Observers. Write weak signals only; never execute.
 * Connector: repeated failures, stuck pending, manual login, retries > 3.
 * Sidecar: called from report handler — manual actions, manual login after system tried, user corrections.
 * Temporal: predictable outcomes approaching, missed events, reliability drops.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

const CONNECTOR_WINDOW_MINUTES = 3
const TEMPORAL_WINDOW_MINUTES = 5

export type AttentionSourceType = 'connector' | 'sidecar' | 'runtime' | 'temporal'

export interface AttentionObservationInput {
  organizationId: string
  sourceType: AttentionSourceType
  subjectType?: string | null
  subjectFingerprint?: string | null
  observationType: string
  observationStrength: number
  details?: Record<string, unknown> | null
}

export async function writeObservation(
  supabase: SupabaseClient,
  input: AttentionObservationInput
): Promise<void> {
  const strength = Math.max(0, Math.min(1, input.observationStrength))
  await supabase.from('attention_observations').insert({
    organization_id: input.organizationId,
    source_type: input.sourceType,
    subject_type: input.subjectType ?? null,
    subject_fingerprint: input.subjectFingerprint ?? null,
    observation_type: input.observationType,
    observation_strength: strength,
    details: input.details ?? {},
  })
}

/**
 * Connector observer: run every 3 min (call from cron). Detect repeated failures, stuck pending, manual login, retries > 3.
 */
export async function runConnectorObserver(supabase: SupabaseClient): Promise<number> {
  const since = new Date(Date.now() - CONNECTOR_WINDOW_MINUTES * 60 * 1000).toISOString()
  let count = 0

  const { data: conns } = await supabase
    .from('org_connections')
    .select('id, organization_id')
    .not('organization_id', 'is', null)
  if (!conns?.length) return 0

  const connectionIds = (conns as { id: string; organization_id: string }[]).map((c) => c.id)
  const orgByConn = new Map((conns as { id: string; organization_id: string }[]).map((c) => [c.id, c.organization_id]))

  const { data: rows } = await supabase
    .from('connector_execution_queue')
    .select('id, connection_id, status, attempts, last_error_code, created_at, payload_json')
    .in('connection_id', connectionIds)
    .gte('created_at', since)

  if (!rows?.length) return 0

  const byOrgSubject: Record<string, { failures: number; manualLogin: number; retries: number; stuck: number }> = {}

  for (const row of rows as Array<{
    connection_id: string
    status: string
    attempts: number
    last_error_code: string | null
    created_at: string
    payload_json: { subjectType?: string; subjectFingerprint?: string } | null
  }>) {
    const orgId = orgByConn.get(row.connection_id)
    if (!orgId) continue
    const st = (row.payload_json?.subjectType ?? 'task') + '|' + (row.payload_json?.subjectFingerprint ?? 'unknown')
    if (!byOrgSubject[orgId + '|' + st]) {
      byOrgSubject[orgId + '|' + st] = { failures: 0, manualLogin: 0, retries: 0, stuck: 0 }
    }
    const rec = byOrgSubject[orgId + '|' + st]

    if (row.status === 'failed') rec.failures++
    if (row.status === 'blocked_needs_reauth' || (row.last_error_code && /reauth|login|auth/i.test(row.last_error_code)))
      rec.manualLogin++
    if ((row.attempts ?? 0) > 3) rec.retries++
    const ageMin = (Date.now() - new Date(row.created_at).getTime()) / 60000
    if (row.status === 'queued' && ageMin > 10) rec.stuck++
  }

  for (const key of Object.keys(byOrgSubject)) {
    const parts = key.split('|')
    const orgId = parts[0]
    const subjectType = parts[1] ?? 'task'
    const subjectFingerprint = parts.slice(2).join('|') || 'unknown'
    const rec = byOrgSubject[key]
    if (rec.failures >= 2) {
      await writeObservation(supabase, {
        organizationId: orgId,
        sourceType: 'connector',
        subjectType: subjectType || 'task',
        subjectFingerprint: subjectFingerprint || 'unknown',
        observationType: 'repeated_failures',
        observationStrength: Math.min(0.9, 0.3 + rec.failures * 0.2),
        details: { count: rec.failures },
      })
      count++
    }
    if (rec.manualLogin >= 1) {
      await writeObservation(supabase, {
        organizationId: orgId,
        sourceType: 'connector',
        subjectType: subjectType || 'task',
        subjectFingerprint: subjectFingerprint || 'unknown',
        observationType: 'manual_login_required',
        observationStrength: 0.7,
        details: {},
      })
      count++
    }
    if (rec.retries >= 1) {
      await writeObservation(supabase, {
        organizationId: orgId,
        sourceType: 'connector',
        subjectType: subjectType || 'task',
        subjectFingerprint: subjectFingerprint || 'unknown',
        observationType: 'retries_high',
        observationStrength: Math.min(0.8, 0.2 + rec.retries * 0.15),
        details: { retries: rec.retries },
      })
      count++
    }
    if (rec.stuck >= 1) {
      await writeObservation(supabase, {
        organizationId: orgId,
        sourceType: 'connector',
        subjectType: subjectType || 'task',
        subjectFingerprint: subjectFingerprint || 'unknown',
        observationType: 'stuck_pending',
        observationStrength: 0.5,
        details: {},
      })
      count++
    }
  }

  return count
}

/**
 * Sidecar observer: call from sidecar report handler. Detect manual login after system tried, user corrections.
 */
export async function runSidecarObserver(
  supabase: SupabaseClient,
  params: {
    organizationId: string
    subjectType: string
    subjectFingerprint: string
    manualLoginRequired?: boolean
    skippedByContract?: boolean
    /** True if report indicates user corrected or repeated an action manually. */
    userCorrected?: boolean
  }
): Promise<number> {
  let count = 0
  if (params.manualLoginRequired) {
    await writeObservation(supabase, {
      organizationId: params.organizationId,
      sourceType: 'sidecar',
      subjectType: params.subjectType,
      subjectFingerprint: params.subjectFingerprint,
      observationType: 'manual_login_after_system',
      observationStrength: 0.7,
      details: {},
    })
    count++
  }
  if (params.userCorrected) {
    await writeObservation(supabase, {
      organizationId: params.organizationId,
      sourceType: 'sidecar',
      subjectType: params.subjectType,
      subjectFingerprint: params.subjectFingerprint,
      observationType: 'user_correction',
      observationStrength: 0.75,
      details: {},
    })
    count++
  }
  return count
}

/**
 * Temporal observer: run every 5 min. Detect missed expected events, reliability drops (from execution_runs).
 */
export async function runTemporalObserver(supabase: SupabaseClient): Promise<number> {
  const since = new Date(Date.now() - TEMPORAL_WINDOW_MINUTES * 60 * 1000).toISOString()
  let count = 0

  const { data: runs } = await supabase
    .from('execution_runs')
    .select('org_id, execution_event_id, status, created_at')
    .gte('started_at', since)

  if (!runs?.length) return 0

  const byOrg: Record<string, { succeeded: number; failed: number }> = {}
  for (const r of runs as Array<{ org_id: string; status: string }>) {
    if (!byOrg[r.org_id]) byOrg[r.org_id] = { succeeded: 0, failed: 0 }
    if (r.status === 'succeeded') byOrg[r.org_id].succeeded++
    else if (r.status === 'failed') byOrg[r.org_id].failed++
  }

  for (const orgId of Object.keys(byOrg)) {
    const rec = byOrg[orgId]
    const total = rec.succeeded + rec.failed
    if (total < 3) continue
    const failRate = rec.failed / total
    if (failRate >= 0.4) {
      await writeObservation(supabase, {
        organizationId: orgId,
        sourceType: 'temporal',
        observationType: 'reliability_drop',
        observationStrength: Math.min(0.8, failRate),
        details: { succeeded: rec.succeeded, failed: rec.failed },
      })
      count++
    }
  }

  return count
}
