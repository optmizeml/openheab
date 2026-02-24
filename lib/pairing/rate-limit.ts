/**
 * PAIRING RATE LIMITING — Prevents abuse without storing PII
 * Uses pairing_sessions table aggregation + optional IP hash
 */

import { createServiceClient } from '@/lib/supabase/service'
import { createHmac } from 'crypto'

// Hardened rate limits for abuse defense (v1.4)
const RATE_LIMIT_SESSION_CREATE_PER_HOUR_USER = 30
const RATE_LIMIT_SESSION_CREATE_PER_HOUR_IP = 60
const RATE_LIMIT_CLAIM_PER_HOUR_USER = 30
const RATE_LIMIT_CLAIM_PER_HOUR_IP = 60
const RATE_LIMIT_WINDOW_HOURS = 1

/**
 * Hash IP address for rate limiting (no PII storage)
 */
export function hashIP(ip: string | null, salt: string): string | null {
  if (!ip) return null
  const secret = process.env.PAIRING_RATE_LIMIT_SECRET || process.env.ONBOARD_PAIRING_SECRET || 'default-secret-change-me'
  return createHmac('sha256', secret).update(ip + salt).digest('hex').slice(0, 16)
}

/**
 * Get client IP from request headers (respects proxies)
 */
export function getClientIP(request: Request): string | null {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) {
    return forwarded.split(',')[0].trim()
  }
  const realIP = request.headers.get('x-real-ip')
  if (realIP) return realIP.trim()
  return null
}

/**
 * Check rate limit for session creation
 */
export async function checkSessionCreateRateLimit(
  userId: string,
  ip: string | null
): Promise<{ allowed: boolean; retryAfterSeconds?: number }> {
  const supabase = createServiceClient()
  const oneHourAgo = new Date(Date.now() - RATE_LIMIT_WINDOW_HOURS * 60 * 60 * 1000)

  // Check by user_id
  const { count: userCount } = await supabase
    .from('pairing_sessions')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', oneHourAgo.toISOString())

  if ((userCount || 0) >= RATE_LIMIT_SESSION_CREATE_PER_HOUR_USER) {
    // Find oldest session in window to calculate retry_after
    const { data: oldest } = await supabase
      .from('pairing_sessions')
      .select('created_at')
      .eq('user_id', userId)
      .gte('created_at', oneHourAgo.toISOString())
      .order('created_at', { ascending: true })
      .limit(1)
      .single()

    const retryAfter = oldest
      ? Math.ceil((RATE_LIMIT_WINDOW_HOURS * 60 * 60 * 1000 - (Date.now() - new Date(oldest.created_at).getTime())) / 1000)
      : RATE_LIMIT_WINDOW_HOURS * 60 * 60

    return { allowed: false, retryAfterSeconds: Math.max(60, retryAfter) }
  }

  // Optional: Check by IP hash if IP available
  if (ip) {
    const ipHash = hashIP(ip, 'session_create')
    if (ipHash) {
      const { count: ipCount } = await supabase
        .from('pairing_sessions')
        .select('*', { count: 'exact', head: true })
        .eq('ip_hash', ipHash)
        .gte('created_at', oneHourAgo.toISOString())

      if ((ipCount || 0) >= RATE_LIMIT_SESSION_CREATE_PER_HOUR_IP) {
        return { allowed: false, retryAfterSeconds: RATE_LIMIT_WINDOW_HOURS * 60 * 60 }
      }
    }
  }

  return { allowed: true }
}

/**
 * Check rate limit for claim
 */
export async function checkClaimRateLimit(
  userId: string,
  ip: string | null
): Promise<{ allowed: boolean; retryAfterSeconds?: number }> {
  const supabase = createServiceClient()
  const oneHourAgo = new Date(Date.now() - RATE_LIMIT_WINDOW_HOURS * 60 * 60 * 1000)

  // Check by user_id
  const { count: userCount } = await supabase
    .from('pairing_sessions')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('status', 'claimed')
    .gte('claimed_at', oneHourAgo.toISOString())

  if ((userCount || 0) >= RATE_LIMIT_CLAIM_PER_HOUR_USER) {
    const { data: oldest } = await supabase
      .from('pairing_sessions')
      .select('claimed_at')
      .eq('user_id', userId)
      .eq('status', 'claimed')
      .gte('claimed_at', oneHourAgo.toISOString())
      .order('claimed_at', { ascending: true })
      .limit(1)
      .single()

    const retryAfter = oldest
      ? Math.ceil((RATE_LIMIT_WINDOW_HOURS * 60 * 60 * 1000 - (Date.now() - new Date(oldest.claimed_at).getTime())) / 1000)
      : RATE_LIMIT_WINDOW_HOURS * 60 * 60

    return { allowed: false, retryAfterSeconds: Math.max(60, retryAfter) }
  }

  return { allowed: true }
}
