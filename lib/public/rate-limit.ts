/**
 * PUBLIC ENDPOINT RATE LIMITING — IP-based throttling for public endpoints
 */

import { createServiceClient } from '@/lib/supabase/service'
import { createHmac } from 'crypto'

const RATE_LIMIT_WINDOW_MINUTES = 1
const RATE_LIMIT_PER_WINDOW = 60 // 60 requests per minute per IP

// V8: Public verify rate limit (30/min/IP)
const PUBLIC_VERIFY_RATE_LIMIT = 30

/**
 * Hash IP for rate limiting (no PII storage)
 */
function hashIP(ip: string | null, salt: string): string | null {
  if (!ip) return null
  const secret = process.env.PUBLIC_RATE_LIMIT_SECRET || process.env.CRON_SECRET || 'default-secret-change-me'
  return createHmac('sha256', secret).update(ip + salt).digest('hex').slice(0, 16)
}

/**
 * Get client IP from request headers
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
 * Check rate limit for public endpoint
 */
export async function checkPublicRateLimit(
  endpoint: string,
  ip: string | null
): Promise<{ allowed: boolean; retryAfterSeconds?: number }> {
  if (!ip) {
    return { allowed: true } // Allow if IP unknown
  }

  const supabase = createServiceClient()
  const ipHash = hashIP(ip, endpoint)
  if (!ipHash) {
    return { allowed: true }
  }

  const windowStart = new Date(Date.now() - RATE_LIMIT_WINDOW_MINUTES * 60 * 1000)

  // Simplified rate limiting (in production, use Redis or similar)
  // For now, track requests but allow all (proper rate limiting requires distributed cache)
  // Record request (best-effort, for abuse detection)
  try {
    await supabase.from('metrics').insert({
      metric_type: 'public_endpoint_request',
      status: 'success',
      metadata: { ip_hash: ipHash, endpoint },
      created_at: new Date().toISOString(),
    })
  } catch {
    // Best-effort; ignore errors
  }

  // V8: Enforce rate limit for public verify endpoint
  if (endpoint === 'verify' || endpoint === 'clearing') {
    // Check rate limit (simplified - use Redis in production)
    const windowStart = new Date(Date.now() - RATE_LIMIT_WINDOW_MINUTES * 60 * 1000)
    const { count } = await supabase
      .from('public_rate_limits')
      .select('id', { count: 'exact', head: true })
      .eq('ip_hash', ipHash)
      .eq('endpoint', endpoint)
      .gte('created_at', windowStart.toISOString())
    
    if ((count ?? 0) >= PUBLIC_VERIFY_RATE_LIMIT) {
      return {
        allowed: false,
        retryAfterSeconds: 60,
      }
    }
    
    // Record request
    try {
      await supabase
        .from('public_rate_limits')
        .insert({
          ip_hash: ipHash,
          endpoint,
          created_at: new Date().toISOString(),
        })
    } catch {
      // Best-effort; ignore
    }
  }
  
  return { allowed: true }
}

/**
 * Record invalid reference attempt (for abuse detection)
 */
export async function recordInvalidReferenceAttempt(ip: string | null, executionEventId: string): Promise<void> {
  if (!ip) return
  
  const supabase = createServiceClient()
  const ipHash = hashIP(ip, 'invalid_ref')
  if (!ipHash) return

  // Record in metrics (not exposed to users)
  try {
    await supabase.from('metrics').insert({
      metric_type: 'invalid_reference_attempt',
      status: 'error',
      metadata: { ip_hash: ipHash, execution_event_id: executionEventId },
      created_at: new Date().toISOString(),
    })
  } catch {
    // Best-effort; ignore errors
  }
  
  // Check for abuse: if same IP has > N invalid references, record incident
  // (Simplified check - in production, use Redis for accurate counting)
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000)
  const { data: recentInvalid } = await supabase
    .from('metrics')
    .select('id')
    .eq('metric_type', 'invalid_reference_attempt')
    .eq('status', 'error')
    .gte('created_at', oneHourAgo.toISOString())
    .limit(11)
  
  if (recentInvalid && recentInvalid.length > 10) {
    // Record incident metric
    try {
      await supabase.from('metrics').insert({
        metric_type: 'reference_abuse_detected',
        status: 'error',
        metadata: { ip_hash: ipHash, invalid_count: recentInvalid.length },
        created_at: new Date().toISOString(),
      })
    } catch {
      // Best-effort; ignore
    }
  }
}
