/**
 * DB-backed rate limiter.
 * Per-scope, per-IP (hashed), per-user. Rolling window.
 */

import { createServiceClient } from '@/lib/supabase/service'
import { addBreadcrumb } from '@/lib/utils/sentry-integration'
import { createHash } from 'crypto'

const WINDOW_MS = 60 * 60 * 1000 // 1 hour
const MAX_PER_WINDOW: Record<string, number> = {
  artifacts: 30,
  delegation_intake: 10,
  delegation_approve: 20,
  profile: 60,
}

function hashIp(ip: string): string {
  return createHash('sha256').update(ip || 'unknown').digest('hex').slice(0, 32)
}

function getScopeLimit(scope: string): number {
  return MAX_PER_WINDOW[scope] ?? 30
}

function getIpFromRequest(request?: Request): string | null {
  if (!request) return null
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()
  return request.headers.get('x-real-ip') ?? null
}

export async function checkRateLimit(opts: {
  scope: string
  ip?: string | null
  userId?: string | null
  request?: Request
}): Promise<{ allowed: boolean; retryAfter?: number }> {
  const limit = getScopeLimit(opts.scope)
  const ipHash = hashIp(opts.ip ?? getIpFromRequest(opts.request) ?? 'unknown')
  const userId = opts.userId ?? null
  const windowStart = new Date(Date.now() - WINDOW_MS).toISOString()

  const supabase = createServiceClient()

  // Find existing row for (scope, ip_hash, user_id) within window
  let q = supabase
    .from('rate_limits')
    .select('id, count')
    .eq('scope', opts.scope)
    .eq('ip_hash', ipHash)
    .gte('window_start', windowStart)
  if (userId) {
    q = q.eq('user_id', userId)
  } else {
    q = q.is('user_id', null)
  }
  const { data: row } = await q.maybeSingle()

  const currentCount = (row?.count as number) ?? 0
  if (currentCount >= limit) {
    addBreadcrumb(`Rate limit exceeded: ${opts.scope}`, 'abuse', 'warning', { scope: opts.scope, limit })
    return { allowed: false, retryAfter: 3600 }
  }

  if (row) {
    await supabase
      .from('rate_limits')
      .update({ count: currentCount + 1 })
      .eq('id', row.id)
  } else {
    await supabase
      .from('rate_limits')
      .insert({
        scope: opts.scope,
        ip_hash: ipHash,
        user_id: userId,
        count: 1,
        window_start: new Date().toISOString(),
      })
  }

  return { allowed: true }
}
