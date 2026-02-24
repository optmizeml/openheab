/**
 * EXECUTION IDEMPOTENCY — Unified idempotency key format across all planes
 * 
 * Execution Reliability Contract (ERC) core: ensures no double-execution
 * across connectors, sidecar, runtime_node, and autopilot planes.
 */

import { createHash } from 'crypto'

export type ExecutionPlane = 'connectors' | 'sidecar' | 'runtime_node' | 'autopilot'
export type ExecutionMode = 'skill' | 'next' | 'all_safe' | 'repair_drift' | 'intent_resolution' | 'autopilot'

export interface ExecutionIdempotencyKeyInput {
  orgId: string
  subjectType: string
  subjectFingerprint: string
  executionEventId?: string | null
  intentId?: string | null
  plane: ExecutionPlane
  mode: ExecutionMode
  actionKeySequenceHash?: string | null
}

/**
 * Build a canonical idempotency key for execution attempts.
 * 
 * Rules:
 * - Stable for same logical attempt within a bounded time window
 * - Unique across planes to prevent accidental collisions
 * - Includes plane to ensure cross-plane uniqueness
 * 
 * Format: sha256(orgId|subjectType|subjectFingerprint|executionEventId|intentId|plane|mode|actionKeySequenceHash)
 * Returns: first 32 hex characters
 */
export function buildExecutionIdempotencyKey(input: ExecutionIdempotencyKeyInput): string {
  const payload = [
    input.orgId,
    input.subjectType,
    input.subjectFingerprint,
    input.executionEventId ?? '',
    input.intentId ?? '',
    input.plane,
    input.mode,
    input.actionKeySequenceHash ?? '',
  ].join('|')
  
  return createHash('sha256').update(payload).digest('hex').slice(0, 32)
}

/**
 * Validate idempotency key format (32 hex characters).
 */
export function isValidIdempotencyKey(key: string): boolean {
  return /^[a-f0-9]{32}$/.test(key)
}
