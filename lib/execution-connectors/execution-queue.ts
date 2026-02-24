/**
 * ZERO-TOUCH CONNECTORS — Guaranteed finish execution queue
 * Enqueue failed connector actions for retry; process via cron.
 * Phase 25: optional behaviorMode shortens backoff for higher-trust relationships.
 */

import { createClient } from '@/lib/supabase/server'
import { applyConfidenceToBackoffMs } from '@/lib/network/execution-confidence'
import type { BehaviorMode } from '@/lib/network/behavior-modes'

export type QueueStatus =
  | 'queued'
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'blocked_needs_reauth'
  | 'blocked_guardian'
  | 'skipped_by_contract'

export interface ConnectorExecutionQueueRow {
  id: string
  connection_id: string
  execution_event_id: string | null
  action_key: string
  idempotency_key: string
  request_idempotency_key?: string | null // ERC cross-plane key
  payload_json: Record<string, unknown>
  status: QueueStatus
  attempts: number
  max_attempts: number
  next_retry_at: string | null
  last_error_code: string | null
  created_at: string
  updated_at: string
}

const INITIAL_BACKOFF_MS = 60_000
const MAX_BACKOFF_MS = 3_600_000

/** Exported for cron to compute next retry when re-queuing. Phase 25: optional behaviorMode shortens backoff. */
export function nextRetryAt(attempts: number, behaviorMode?: BehaviorMode): string {
  const rawBackoff = Math.min(
    INITIAL_BACKOFF_MS * Math.pow(2, attempts) + Math.random() * 10_000,
    MAX_BACKOFF_MS
  )
  const backoff = Math.min(
    applyConfidenceToBackoffMs(rawBackoff, behaviorMode),
    MAX_BACKOFF_MS_HARD
  )
  return new Date(Date.now() + backoff).toISOString()
}

export interface EnqueueInput {
  connectionId: string
  executionEventId: string | null
  actionKey: string
  idempotencyKey: string
  requestIdempotencyKey?: string | null // Cross-plane ERC idempotency key
  payloadJson: Record<string, unknown>
  status: QueueStatus
  lastErrorCode?: string | null
}

/**
 * Enqueue a connector execution for retry (or mark blocked).
 * Returns queue row id when status is 'queued' (for feed undo reference).
 */
export async function enqueueConnectorExecution(input: EnqueueInput): Promise<string | null> {
  const supabase = await createClient()
  const nextRetry =
    input.status === 'queued' ? nextRetryAt(0) : null

  const { data, error } = await supabase
    .from('connector_execution_queue')
    .upsert(
      {
        connection_id: input.connectionId,
        execution_event_id: input.executionEventId,
        action_key: input.actionKey,
        idempotency_key: input.idempotencyKey,
        request_idempotency_key: input.requestIdempotencyKey ?? null,
        payload_json: input.payloadJson,
        status: input.status,
        attempts: 0,
        max_attempts: 12,
        next_retry_at: nextRetry,
        last_error_code: input.lastErrorCode ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'connection_id,idempotency_key' }
    )
    .select('id')
    .single()

  if (error) throw error
  return input.status === 'queued' ? (data as { id: string }).id : null
}

/** Per-provider concurrency limits (cron process scope). */
export const PROVIDER_CONCURRENCY: Record<string, number> = {
  slack: 10,
  jira: 5,
  zendesk: 5,
  google: 10,
  stripe: 5,
  salesforce: 3,
  okta: 3,
  microsoft: 5,
  xero: 3,
}

/** Max backoff ceiling (prevents infinite retry delays) */
export const MAX_BACKOFF_MS_HARD = 24 * 60 * 60 * 1000 // 24 hours max

export interface GetAndLockResult {
  items: ConnectorExecutionQueueRow[]
  throttledOrganizationIds: string[]
}

/**
 * Get queued items where next_retry_at <= now, respecting per-provider concurrency; then lock.
 * Returns locked items and org IDs for throttled (skipped due to concurrency) items.
 */
export async function getAndLockDueQueueItems(limit: number = 10): Promise<ConnectorExecutionQueueRow[]> {
  const result = await getAndLockDueQueueItemsWithThrottled(limit)
  return result.items
}

export async function getAndLockDueQueueItemsWithThrottled(limit: number = 10): Promise<GetAndLockResult> {
  const supabase = await createClient()
  const now = new Date().toISOString()

  const { data: list } = await supabase
    .from('connector_execution_queue')
    .select('*')
    .eq('status', 'queued')
    .lte('next_retry_at', now)
    .limit(limit * 4)
    .order('next_retry_at', { ascending: true })

  if (!list?.length) return { items: [], throttledOrganizationIds: [] }

  const connectionIds = [...new Set((list as ConnectorExecutionQueueRow[]).map((r) => r.connection_id))]
  const { data: connections } = await supabase
    .from('org_connections')
    .select('id, system_name, organization_id')
    .in('id', connectionIds)
  const providerByConn = new Map<string, string>()
  const orgByConn = new Map<string, string>()
  for (const c of connections || []) {
    const row = c as { id: string; system_name: string; organization_id: string }
    providerByConn.set(row.id, row.system_name)
    orgByConn.set(row.id, row.organization_id)
  }

  const byProvider: Record<string, ConnectorExecutionQueueRow[]> = {}
  for (const row of list as ConnectorExecutionQueueRow[]) {
    if ((row.attempts ?? 0) >= (row.max_attempts ?? 12)) continue
    const provider = providerByConn.get(row.connection_id) ?? 'unknown'
    if (!byProvider[provider]) byProvider[provider] = []
    byProvider[provider].push(row)
  }

  const cap = (p: string) => PROVIDER_CONCURRENCY[p] ?? 3
  const selected: ConnectorExecutionQueueRow[] = []
  const throttledOrganizationIds: string[] = []
  
  // Fairness: round-robin across orgs per provider to prevent starvation
  const orgQueues: Record<string, ConnectorExecutionQueueRow[]> = {}
  for (const provider of Object.keys(byProvider)) {
    const items = byProvider[provider]
    // Group by org for fairness
    for (const item of items) {
      const orgId = orgByConn.get(item.connection_id)
      if (orgId) {
        if (!orgQueues[orgId]) orgQueues[orgId] = []
        orgQueues[orgId].push(item)
      }
    }
    
    // Round-robin selection: take 1 from each org until cap reached
    const providerSelected: ConnectorExecutionQueueRow[] = []
    const orgIds = Object.keys(orgQueues)
    let round = 0
    while (providerSelected.length < cap(provider) && orgIds.length > 0) {
      for (const orgId of orgIds) {
        if (providerSelected.length >= cap(provider)) break
        const orgQueue = orgQueues[orgId]
        if (orgQueue.length > round) {
          providerSelected.push(orgQueue[round])
        }
      }
      round++
      // Remove orgs that are exhausted
      for (const orgId of orgIds.slice()) {
        if (orgQueues[orgId].length <= round) {
          const idx = orgIds.indexOf(orgId)
          if (idx >= 0) orgIds.splice(idx, 1)
        }
      }
    }
    
    selected.push(...providerSelected)
    
    // Mark remaining as throttled
    for (const orgId of Object.keys(orgQueues)) {
      const orgQueue = orgQueues[orgId]
      const taken = providerSelected.filter(item => orgByConn.get(item.connection_id) === orgId).length
      if (orgQueue.length > taken) {
        throttledOrganizationIds.push(orgId)
      }
    }
  }
  
  selected.sort((a, b) => (a.next_retry_at ?? '').localeCompare(b.next_retry_at ?? ''))
  const toLock = selected.slice(0, limit)
  for (const item of selected.slice(limit)) {
    const orgId = orgByConn.get(item.connection_id)
    if (orgId) throttledOrganizationIds.push(orgId)
  }

  const out: ConnectorExecutionQueueRow[] = []
  for (const row of toLock) {
    const r = row as unknown as Record<string, unknown>
    const { data: updated } = await supabase
      .from('connector_execution_queue')
      .update({
        status: 'running',
        attempts: (r.attempts as number) + 1,
        updated_at: now,
      })
      .eq('id', r.id)
      .eq('status', 'queued')
      .select()
      .single()
    if (updated) out.push(updated as ConnectorExecutionQueueRow)
  }
  return { items: out, throttledOrganizationIds }
}

/**
 * Update queue row status and optional next_retry_at / last_error_code / detail_json.
 */
export async function updateQueueStatus(
  id: string,
  status: QueueStatus,
  opts?: { lastErrorCode?: string | null; nextRetryAt?: string | null; detailJson?: Record<string, unknown> }
): Promise<void> {
  const supabase = await createClient()
  const payload: Record<string, unknown> = {
    status,
    updated_at: new Date().toISOString(),
  }
  if (opts?.lastErrorCode !== undefined) payload.last_error_code = opts.lastErrorCode
  if (opts?.nextRetryAt !== undefined) payload.next_retry_at = opts.nextRetryAt
  if (opts?.detailJson !== undefined) payload.detail_json = opts.detailJson

  await supabase.from('connector_execution_queue').update(payload).eq('id', id)
}

/**
 * Count queued or failed (pending finish) for a connection in last N days.
 */
export async function countPendingFinishesForConnection(
  connectionId: string,
  sinceDays: number = 7
): Promise<{ queued: number; failed: number; lastErrorCode: string | null }> {
  const supabase = await createClient()
  const since = new Date(Date.now() - sinceDays * 24 * 60 * 60 * 1000).toISOString()

  const { data: rows } = await supabase
    .from('connector_execution_queue')
    .select('status, last_error_code')
    .eq('connection_id', connectionId)
    .gte('created_at', since)

  let queued = 0
  let failed = 0
  let lastErrorCode: string | null = null
  for (const r of rows || []) {
    const row = r as { status: string; last_error_code: string | null }
    if (row.status === 'queued' || row.status === 'running') queued++
    if (row.status === 'failed') {
      failed++
      if (row.last_error_code) lastErrorCode = row.last_error_code
    }
  }
  return { queued, failed, lastErrorCode }
}
