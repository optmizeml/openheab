/**
 * IDEMPOTENCY KEY CLAIMING — Cross-plane replay defense
 * 
 * Execution Reliability Contract (ERC): All planes must claim an idempotency key
 * before enqueueing work. If already claimed, return "already_enqueued" without side effects.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { ExecutionPlane } from './idempotency'

export interface ClaimResult {
  claimed: boolean
  existingStatus?: 'claimed' | 'completed' | 'failed'
  existingSource?: ExecutionPlane
  existingRunId?: string | null
}

/**
 * Claim an idempotency key for execution.
 * 
 * Returns:
 * - { claimed: true } if successfully claimed
 * - { claimed: false, existingStatus, existingSource } if already claimed
 * 
 * This prevents duplicate enqueue across planes (connectors, sidecar, runtime_node, autopilot).
 */
export async function claimIdempotencyKey(
  supabase: SupabaseClient,
  orgId: string,
  key: string,
  source: ExecutionPlane
): Promise<ClaimResult> {
  // Try to insert (claim)
  const { data, error } = await supabase
    .from('execution_idempotency_keys')
    .insert({
      organization_id: orgId,
      idempotency_key: key,
      source,
      status: 'claimed',
      first_seen_at: new Date().toISOString(),
      last_seen_at: new Date().toISOString(),
    })
    .select('status, source, run_id')
    .single()

  if (error) {
    // Check if it's a unique constraint violation (already exists)
    if (error.code === '23505') {
      // Fetch existing record
      const { data: existing } = await supabase
        .from('execution_idempotency_keys')
        .select('status, source, run_id')
        .eq('organization_id', orgId)
        .eq('idempotency_key', key)
        .single()

      if (existing) {
        return {
          claimed: false,
          existingStatus: existing.status as 'claimed' | 'completed' | 'failed',
          existingSource: existing.source as ExecutionPlane,
          existingRunId: existing.run_id,
        }
      }
    }
    throw error
  }

  return { claimed: true }
}

/**
 * Update idempotency key status (e.g., when execution completes or fails).
 */
export async function updateIdempotencyKeyStatus(
  supabase: SupabaseClient,
  orgId: string,
  key: string,
  status: 'completed' | 'failed',
  runId?: string | null
): Promise<void> {
  await supabase
    .from('execution_idempotency_keys')
    .update({
      status,
      run_id: runId ?? null,
      last_seen_at: new Date().toISOString(),
    })
    .eq('organization_id', orgId)
    .eq('idempotency_key', key)
}
