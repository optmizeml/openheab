/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Idempotency
 *
 * Deterministic idempotency keys and connector_action_records helpers.
 * CAL/migration 137 owns adapter_action_records; zero-touch path uses this only.
 */

import { createHash } from 'crypto'
import { createClient } from '@/lib/supabase/server'

export type ConnectorOutcome = 'completed' | 'skipped_idempotent' | 'failed'

export interface ConnectorActionRecordInput {
  connectionId: string
  idempotencyKey: string
  executionEventId?: string | null
  receiptHash?: string | null
  actionKey: string
  externalRecordId?: string | null
  outcome: ConnectorOutcome
  detail?: Record<string, unknown>
  /** Phase 38: 'intent_resolution' when action originates from intent fulfillment (protocol-driven). */
  source?: 'user_triggered' | 'intent_resolution' | null
}

/**
 * Build a deterministic idempotency key (sha256) from connection + action + optional ids.
 * No PII; safe for storage and uniqueness.
 */
export function buildConnectorIdempotencyKey(params: {
  connectionId: string
  actionKey: string
  externalRecordId?: string | null
  executionEventId?: string | null
}): string {
  const parts = [
    params.connectionId,
    params.actionKey,
    params.externalRecordId ?? '',
    params.executionEventId ?? '',
  ]
  const payload = parts.join('|')
  return createHash('sha256').update(payload, 'utf8').digest('hex')
}

/**
 * Find existing connector action record by connection and idempotency key.
 */
export async function findConnectorActionRecord(
  connectionId: string,
  idempotencyKey: string
): Promise<{ id: number; outcome: ConnectorOutcome } | null> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('connector_action_records')
    .select('id, outcome')
    .eq('connection_id', connectionId)
    .eq('idempotency_key', idempotencyKey)
    .maybeSingle()

  if (!data) return null
  return { id: data.id as number, outcome: data.outcome as ConnectorOutcome }
}

/**
 * Record a connector action (insert). On unique violation, treat as idempotent success.
 * detail must not contain PII or secrets; use safe error codes only.
 */
export async function recordConnectorActionRecord(
  input: ConnectorActionRecordInput
): Promise<'inserted' | 'duplicate'> {
  const supabase = await createClient()
  const detail = input.detail ?? {}
  const row: Record<string, unknown> = {
    connection_id: input.connectionId,
    idempotency_key: input.idempotencyKey,
    execution_event_id: input.executionEventId ?? null,
    receipt_hash: input.receiptHash ?? null,
    action_key: input.actionKey,
    external_record_id: input.externalRecordId ?? null,
    outcome: input.outcome,
    detail_json: detail,
  }
  if (input.source != null) row.source = input.source
  const { error } = await supabase.from('connector_action_records').insert(row)

  if (error) {
    if (error.code === '23505') {
      return 'duplicate'
    }
    throw error
  }
  return 'inserted'
}
