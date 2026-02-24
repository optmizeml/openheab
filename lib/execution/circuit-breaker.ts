/**
 * CIRCUIT BREAKER — Per-provider failure protection
 * 
 * Execution Reliability Contract (ERC): Prevents cascading vendor failures
 * by temporarily blocking execution to a provider after repeated failures.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export type CircuitBreakerState = 'closed' | 'open' | 'half_open' | 'locked_open'

export interface CircuitBreakerStatus {
  blocked: boolean
  reason?: string
  nextRetryAt?: string
  state: CircuitBreakerState
  failureCount5m: number
}

const FAILURE_THRESHOLD = 5 // Open after 5 failures in 5 minutes
const COOLDOWN_MINUTES = 10 // Half-open after 10 minutes
const HALF_OPEN_WINDOW_MINUTES = 2 // Allow 1 attempt in 2 minutes when half-open
const ESCALATION_THRESHOLD = 3 // Lock open after 3 opens in 1 hour

/**
 * Record a failure for a provider (increments failure count, may open circuit).
 */
export async function recordFailure(
  supabase: SupabaseClient,
  orgId: string,
  provider: string,
  errorCode: string
): Promise<void> {
  const now = new Date()
  const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000)

  // Get or create circuit breaker record
  const { data: existing } = await supabase
    .from('provider_circuit_breakers')
    .select('*')
    .eq('organization_id', orgId)
    .eq('provider', provider)
    .single()

  if (existing) {
    // Don't update if locked_open (requires admin reset)
    if (existing.state === 'locked_open') {
      return
    }

    // Reset failure count if failures are older than 5 minutes
    const failureCount = existing.state === 'open' && existing.opened_at
      ? existing.failure_count_5m
      : (existing.failure_count_5m || 0) + 1

    let newState: CircuitBreakerState =
      failureCount >= FAILURE_THRESHOLD ? 'open' : existing.state

    // Check escalation: if opening 3+ times in 1 hour, lock open
    if (newState === 'open' && existing.opened_at) {
      const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000)
      const lastOpenAt = new Date(existing.opened_at)
      
      if (lastOpenAt >= oneHourAgo) {
        const openCount1h = (existing.open_count_1h || 0) + 1
        if (openCount1h >= ESCALATION_THRESHOLD) {
          newState = 'locked_open'
        }
      }
    }

    await supabase
      .from('provider_circuit_breakers')
      .update({
        state: newState,
        failure_count_5m: failureCount,
        last_error_code: errorCode,
        opened_at: newState === 'open' || newState === 'locked_open' ? now.toISOString() : existing.opened_at,
        last_open_at: newState === 'open' || newState === 'locked_open' ? now.toISOString() : existing.last_open_at,
        open_count_1h: newState === 'open' || newState === 'locked_open' 
          ? ((existing.open_count_1h || 0) + 1)
          : existing.open_count_1h,
        locked_at: newState === 'locked_open' ? now.toISOString() : existing.locked_at,
        lock_reason: newState === 'locked_open' 
          ? 'Repeated instability detected (3+ opens in 1 hour)'
          : existing.lock_reason,
        next_retry_at:
          newState === 'open'
            ? new Date(now.getTime() + COOLDOWN_MINUTES * 60 * 1000).toISOString()
            : existing.next_retry_at,
        updated_at: now.toISOString(),
      })
      .eq('organization_id', orgId)
      .eq('provider', provider)
  } else {
    // Create new record (1 failure so far; open only when count >= FAILURE_THRESHOLD)
    await supabase.from('provider_circuit_breakers').insert({
      organization_id: orgId,
      provider,
      state: 'closed',
      failure_count_5m: 1,
      last_error_code: errorCode,
      opened_at: null,
      next_retry_at: null,
    })
  }
}

/**
 * Record a success for a provider (closes circuit if half-open).
 */
export async function recordSuccess(
  supabase: SupabaseClient,
  orgId: string,
  provider: string
): Promise<void> {
  const { data: existing } = await supabase
    .from('provider_circuit_breakers')
    .select('*')
    .eq('organization_id', orgId)
    .eq('provider', provider)
    .single()

  if (existing && existing.state === 'half_open') {
    // Success in half-open state closes the circuit
    await supabase
      .from('provider_circuit_breakers')
      .update({
        state: 'closed',
        failure_count_5m: 0,
        opened_at: null,
        next_retry_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq('organization_id', orgId)
      .eq('provider', provider)
  } else if (existing && existing.state === 'open') {
    // Transition from open to half-open after cooldown
    const openedAt = existing.opened_at ? new Date(existing.opened_at) : new Date()
    const cooldownEnd = new Date(openedAt.getTime() + COOLDOWN_MINUTES * 60 * 1000)
    const now = new Date()

    if (now >= cooldownEnd) {
      await supabase
        .from('provider_circuit_breakers')
        .update({
          state: 'half_open',
          next_retry_at: new Date(now.getTime() + HALF_OPEN_WINDOW_MINUTES * 60 * 1000).toISOString(),
          updated_at: now.toISOString(),
        })
        .eq('organization_id', orgId)
        .eq('provider', provider)
    }
  }
}

/**
 * Check if execution to a provider should be blocked by circuit breaker.
 */
export async function shouldBlock(
  supabase: SupabaseClient,
  orgId: string,
  provider: string
): Promise<CircuitBreakerStatus> {
  const { data: breaker } = await supabase
    .from('provider_circuit_breakers')
    .select('*')
    .eq('organization_id', orgId)
    .eq('provider', provider)
    .single()

  if (!breaker) {
    return { blocked: false, state: 'closed', failureCount5m: 0 }
  }

  const now = new Date()
  const state = breaker.state as CircuitBreakerState

  // Locked open: always blocked, requires admin reset
  if (state === 'locked_open') {
    return {
      blocked: true,
      reason: `Provider ${provider} execution paused — repeated instability detected. Admin intervention required.`,
      state: 'locked_open',
      failureCount5m: breaker.failure_count_5m || 0,
    }
  }

  // Check if open circuit should transition to half-open
  if (state === 'open' && breaker.opened_at) {
    const openedAt = new Date(breaker.opened_at)
    const cooldownEnd = new Date(openedAt.getTime() + COOLDOWN_MINUTES * 60 * 1000)
    if (now >= cooldownEnd) {
      // Auto-transition to half-open
      await supabase
        .from('provider_circuit_breakers')
        .update({
          state: 'half_open',
          next_retry_at: new Date(now.getTime() + HALF_OPEN_WINDOW_MINUTES * 60 * 1000).toISOString(),
        })
        .eq('organization_id', orgId)
        .eq('provider', provider)
      return {
        blocked: false, // Allow one attempt in half-open
        state: 'half_open',
        failureCount5m: breaker.failure_count_5m || 0,
        nextRetryAt: new Date(now.getTime() + HALF_OPEN_WINDOW_MINUTES * 60 * 1000).toISOString(),
      }
    }
    return {
      blocked: true,
      reason: `Provider ${provider} temporarily unavailable (${breaker.failure_count_5m || 0} failures in 5m)`,
      nextRetryAt: breaker.next_retry_at || undefined,
      state: 'open',
      failureCount5m: breaker.failure_count_5m || 0,
    }
  }

  // Half-open: allow one attempt
  if (state === 'half_open') {
    return {
      blocked: false,
      state: 'half_open',
      failureCount5m: breaker.failure_count_5m || 0,
      nextRetryAt: breaker.next_retry_at || undefined,
    }
  }

  // Closed: allow execution
  return {
    blocked: false,
    state: 'closed',
    failureCount5m: breaker.failure_count_5m || 0,
  }
}
