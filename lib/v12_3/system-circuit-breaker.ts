/**
 * V12.3 — Circuit Breakers Per System
 * Rolling 5-minute failure rate; open at >30% for 3 minutes.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'

const ROLLING_WINDOW_MS = 5 * 60 * 1000 // 5 minutes
const FAILURE_RATE_THRESHOLD = 0.3 // 30%
const COOLDOWN_MS = 3 * 60 * 1000 // 3 minutes

const openCircuits = new Map<string, { openedAt: number }>()

export const CIRCUIT_OPEN_MESSAGE = "This system is temporarily unavailable."

export function isCircuitOpen(systemKey: string): boolean {
  const state = openCircuits.get(systemKey)
  if (!state) return false
  if (Date.now() - state.openedAt >= COOLDOWN_MS) {
    openCircuits.delete(systemKey)
    return false
  }
  return true
}

export function openCircuit(systemKey: string): void {
  openCircuits.set(systemKey, { openedAt: Date.now() })
}

/**
 * Record success/failure and possibly open circuit.
 */
export async function recordSystemOutcome(
  supabase: SupabaseClient,
  organizationId: string,
  systemKey: string,
  success: boolean
): Promise<void> {
  const service = createServiceClient()
  const since = new Date(Date.now() - ROLLING_WINDOW_MS).toISOString()

  // Use a simple in-memory rolling window for circuit logic (or persist in DB).
  // Here we use execution_events or similar; if no table, use in-memory only.
  const key = `${organizationId}:${systemKey}`
  if (success) {
    // Success doesn't open circuit; only failure rate does
    return
  }

  // Check recent outcomes for this system (simplified: open after N failures)
  let failureCount = 0
  try {
    const res = await service
      .from('execution_events')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('subject_type', systemKey)
      .eq('finality_level', 'hard_failure')
      .gte('created_at', since)
    failureCount = res.count ?? 0
  } catch {
    // use 0
  }

  let totalCount = 0
  try {
    const res = await service
      .from('execution_events')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('subject_type', systemKey)
      .gte('created_at', since)
    totalCount = res.count ?? 0
  } catch {
    // use 0
  }

  const total = totalCount || 1
  const failures = failureCount
  const rate = failures / total

  if (rate > FAILURE_RATE_THRESHOLD) {
    openCircuit(key)
  }
}

/**
 * Get circuit status for a system (for health dashboard).
 */
export function getCircuitStatus(systemKey: string): { open: boolean; message?: string } {
  if (isCircuitOpen(systemKey)) {
    return { open: true, message: CIRCUIT_OPEN_MESSAGE }
  }
  return { open: false }
}

/**
 * Get all open circuit keys (for health dashboard).
 */
export function getOpenCircuitKeys(): string[] {
  const now = Date.now()
  const open: string[] = []
  for (const [key, state] of openCircuits) {
    if (now - state.openedAt < COOLDOWN_MS) {
      open.push(key)
    } else {
      openCircuits.delete(key)
    }
  }
  return open
}
