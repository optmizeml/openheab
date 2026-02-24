/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Rate Limiter
 * 
 * Token bucket rate limiting per connector to avoid provider bans.
 */

import { createClient } from '@/lib/supabase/server'

interface RateLimitState {
  tokens: number
  lastRefill: number
}

const RATE_LIMITS: Record<string, { capacity: number; refillRate: number }> = {
  jira: { capacity: 100, refillRate: 2 }, // 2 per second
  zendesk: { capacity: 200, refillRate: 4 }, // 4 per second
  slack: { capacity: 20, refillRate: 1 }, // 1 per second (Tier 2)
  google: { capacity: 100, refillRate: 2 },
  microsoft: { capacity: 100, refillRate: 2 },
  okta: { capacity: 100, refillRate: 2 },
  xero: { capacity: 60, refillRate: 1 }, // 1 per second
}

/**
 * Check if action is allowed (rate limit check).
 * Returns true if allowed, false if rate limited.
 */
export async function checkRateLimit(
  connectionId: string,
  systemName: string
): Promise<{ allowed: boolean; retryAfter?: number }> {
  const limit = RATE_LIMITS[systemName] || { capacity: 50, refillRate: 1 }
  const supabase = await createClient()

  // Get or create rate limit state
  const { data: stateRow } = await supabase
    .from('connector_rate_limits')
    .select('tokens, last_refill')
    .eq('connection_id', connectionId)
    .single()

  const now = Date.now()
  let tokens = limit.capacity
  let lastRefill = now

  if (stateRow) {
    tokens = stateRow.tokens || limit.capacity
    lastRefill = new Date(stateRow.last_refill).getTime()

    // Refill tokens
    const elapsed = (now - lastRefill) / 1000 // seconds
    const refillAmount = elapsed * limit.refillRate
    tokens = Math.min(limit.capacity, tokens + refillAmount)
  }

  // Check if tokens available
  if (tokens < 1) {
    const retryAfter = Math.ceil((1 - tokens) / limit.refillRate)
    return { allowed: false, retryAfter }
  }

  // Consume token
  tokens -= 1

  // Update state
  await supabase.from('connector_rate_limits').upsert(
    {
      connection_id: connectionId,
      tokens,
      last_refill: new Date(now).toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      onConflict: 'connection_id',
    }
  )

  return { allowed: true }
}
