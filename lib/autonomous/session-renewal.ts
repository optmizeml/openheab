/**
 * ZERO-TOUCH IDENTITY & ACCESS CONTINUITY — PART 2 + B2/B3: Session Renewal Engine
 * Renew BEFORE expiry. Locking, per-domain rate limit, jitter. Safe allowlist only.
 */

import { createClient } from '@/lib/supabase/server'
import type { IdentityPresence, SessionRenewalSchedule } from './types'
import { recordAccessEvent } from './access-events'
import { isPresenceInCaptchaCooldown } from './captcha-avoidance'

const RENEWAL_WINDOW_HOURS = 4
const JITTER_SEC_DEFAULT = 300
const MAX_ACTIONS_PER_DOMAIN_PER_HOUR = 4
const SAFE_REFRESH_PATHS = ['/dashboard', '/billing', '/billing/overview', '/invoices', '/notifications', '/profile']

/**
 * Predict when session will expire based on presence continuity score and history.
 */
export async function predictSessionExpiry(presence: IdentityPresence): Promise<Date> {
  const baseHours = presence.expectedReauthWindowHours ?? 24
  const continuityMultiplier = 0.5 + presence.continuityScore * 0.5
  const riskMultiplier =
    presence.riskState === 'healthy' ? 1.0
    : presence.riskState === 'aging' ? 0.8
    : presence.riskState === 'fragile' ? 0.6
    : 0.4
  const predictedHours = baseHours * continuityMultiplier * riskMultiplier
  return new Date(Date.now() + predictedHours * 60 * 60 * 1000)
}

/**
 * B2: Schedule proactive renewal. Durable schedule with next_run_at + jitter_sec.
 */
export async function scheduleRenewalWindow(presence: IdentityPresence): Promise<SessionRenewalSchedule> {
  const supabase = await createClient()
  const expiry = await predictSessionExpiry(presence)
  const renewalBeforeExpiryHours = Math.max(2, Math.min(12, (presence.expectedReauthWindowHours ?? 24) * 0.3))
  const nextRenewalAt = new Date(expiry.getTime() - renewalBeforeExpiryHours * 60 * 60 * 1000)
  const windowStart = new Date(nextRenewalAt.getTime() - RENEWAL_WINDOW_HOURS * 60 * 60 * 1000)
  const windowEnd = new Date(nextRenewalAt.getTime() + RENEWAL_WINDOW_HOURS * 60 * 60 * 1000)
  const jitterSec = JITTER_SEC_DEFAULT + Math.floor(Math.random() * 300)
  const nextRunAt = new Date(nextRenewalAt.getTime() + (Math.random() - 0.5) * jitterSec * 1000)

  const { data: existing } = await supabase
    .from('session_renewal_schedules')
    .select('*')
    .eq('presence_id', presence.id)
    .single()

  if (existing) {
    const { data: updated } = await supabase
      .from('session_renewal_schedules')
      .update({
        next_renewal_at: nextRenewalAt.toISOString(),
        renewal_window_start: windowStart.toISOString(),
        renewal_window_end: windowEnd.toISOString(),
        next_run_at: nextRunAt.toISOString(),
        jitter_sec: jitterSec,
        status: 'pending',
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
      .select()
      .single()
    await recordAccessEvent({ presenceId: presence.id, domain: presence.primaryDomain, eventType: 'renewal_scheduled', detail: { nextRunAt: nextRunAt.toISOString() } })
    return mapSchedule(updated!)
  }

  const { data: created } = await supabase
    .from('session_renewal_schedules')
    .insert({
      presence_id: presence.id,
      next_renewal_at: nextRenewalAt.toISOString(),
      renewal_window_start: windowStart.toISOString(),
      renewal_window_end: windowEnd.toISOString(),
      next_run_at: nextRunAt.toISOString(),
      jitter_sec: jitterSec,
      status: 'pending',
    })
    .select()
    .single()

  await recordAccessEvent({ presenceId: presence.id, domain: presence.primaryDomain, eventType: 'renewal_scheduled', detail: { nextRunAt: nextRunAt.toISOString() } })
  return mapSchedule(created!)
}

/**
 * B3: Safe allowlist only. dashboard, billing overview, invoices list, notifications, read-only profile.
 */
export async function performSoftActivity(domain: string, _presence: IdentityPresence): Promise<boolean> {
  const path = SAFE_REFRESH_PATHS[Math.floor(Math.random() * SAFE_REFRESH_PATHS.length)]
  const url = `https://${domain}${path}`

  try {
    const { browserOperator } = await import('@/lib/executeos/browser-operator')
    await browserOperator.navigate(url, { waitFor: 'networkidle', timeout: 10000 })
    await new Promise((resolve) => setTimeout(resolve, 2000 + Math.random() * 3000))
    return true
  } catch (e) {
    console.warn(`Soft activity failed for ${domain}:`, e)
    return false
  }
}

/**
 * B2/B4: Refresh session proactively. Respect captcha cooldown. Caller must hold presence lock.
 */
export async function refreshSessionProactively(presence: IdentityPresence, runId?: string): Promise<boolean> {
  if (await isPresenceInCaptchaCooldown(presence.id)) return false

  const supabase = await createClient()
  const { data: schedule } = await supabase
    .from('session_renewal_schedules')
    .select('*')
    .eq('presence_id', presence.id)
    .single()

  if (!schedule) {
    await scheduleRenewalWindow(presence)
    return false
  }

  const now = new Date()
  const nextRunAt = (schedule as any).next_run_at ? new Date((schedule as any).next_run_at) : null
  if (nextRunAt && now < nextRunAt) return false

  const windowEnd = new Date((schedule as any).renewal_window_end)
  if (now > windowEnd) return false

  const actionsLastHour = await getDomainActionCountLastHour(supabase, presence.primaryDomain)
  if (actionsLastHour >= MAX_ACTIONS_PER_DOMAIN_PER_HOUR) return false

  await supabase
    .from('session_renewal_schedules')
    .update({ status: 'running', last_run_at: now.toISOString() })
    .eq('id', schedule.id)
  await recordAccessEvent({ presenceId: presence.id, runId: runId ?? undefined, domain: presence.primaryDomain, eventType: 'renewal_started' })

  let success = false
  try {
    success = await performSoftActivity(presence.primaryDomain, presence)
  } catch (e) {
    await recordAccessEvent({ presenceId: presence.id, runId: runId ?? undefined, domain: presence.primaryDomain, eventType: 'renewal_failed', detail: { error: (e as Error).message } })
  }

  await supabase
    .from('session_renewal_schedules')
    .update({
      status: success ? 'completed' : 'failed',
      last_renewed_at: success ? now.toISOString() : (schedule as any).last_renewed_at,
      renewal_count: ((schedule as any).renewal_count ?? 0) + (success ? 1 : 0),
      updated_at: now.toISOString(),
    })
    .eq('id', schedule.id)

  if (success) {
    await supabase
      .from('identity_presences')
      .update({ last_validated_at: now.toISOString(), updated_at: now.toISOString() })
      .eq('id', presence.id)
    await recordAccessEvent({ presenceId: presence.id, runId: runId ?? undefined, domain: presence.primaryDomain, eventType: 'renewal_succeeded' })
  }

  return success
}

async function getDomainActionCountLastHour(supabase: Awaited<ReturnType<typeof createClient>>, domain: string): Promise<number> {
  const since = new Date(Date.now() - 60 * 60 * 1000)
  const { count } = await supabase
    .from('access_events')
    .select('*', { count: 'exact', head: true })
    .eq('domain', domain)
    .in('event_type', ['renewal_started', 'renewal_succeeded'])
    .gte('created_at', since.toISOString())
  return count ?? 0
}

function mapSchedule(row: any): SessionRenewalSchedule {
  return {
    id: row.id,
    presenceId: row.presence_id,
    nextRenewalAt: new Date(row.next_renewal_at),
    renewalWindowStart: new Date(row.renewal_window_start),
    renewalWindowEnd: new Date(row.renewal_window_end),
    lastRenewedAt: row.last_renewed_at ? new Date(row.last_renewed_at) : undefined,
    renewalCount: row.renewal_count ?? 0,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}

export { SAFE_REFRESH_PATHS }
