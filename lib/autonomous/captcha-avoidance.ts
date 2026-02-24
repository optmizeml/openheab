/**
 * ZERO-TOUCH IDENTITY & ACCESS CONTINUITY — PART 5: Captcha Avoidance + B4 Loop Breaker
 * Do NOT solve captchas automatically. Avoid triggering them.
 * Two captchas in 24h => cooldown 12–24h, stop proactive renewals, observe only.
 */

import { createClient } from '@/lib/supabase/server'
import type { ChallengePattern } from './types'
import { recordAccessEvent } from './access-events'

const HIGH_FREQUENCY_THRESHOLD = 0.3
const ACTION_DELAY_MS = 2000
const PATH_CHANGE_THRESHOLD = 0.5
const CAPTCHA_COOLDOWN_HOURS = 18
const CAPTCHA_COUNT_WINDOW_MS = 24 * 60 * 60 * 1000

/**
 * Record captcha trigger for domain + action. If presenceId provided, update presence captcha count and set cooldown if 2+ in 24h.
 */
export async function recordCaptchaTrigger(
  domain: string,
  action: string,
  triggerSignals: Record<string, unknown>,
  presenceId?: string
): Promise<void> {
  const supabase = await createClient()
  const { data: existing } = await supabase
    .from('challenge_patterns')
    .select('*')
    .eq('domain', domain)
    .eq('action', action)
    .single()

  const frequency = existing
    ? Math.min(1, ((existing as any).challenge_frequency ?? 0) * 0.9 + 0.1)
    : 0.1

  if (existing) {
    await supabase
      .from('challenge_patterns')
      .update({
        challenge_frequency: frequency,
        trigger_signals: triggerSignals,
        last_triggered_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
  } else {
    await supabase.from('challenge_patterns').insert({
      domain,
      action,
      challenge_frequency: frequency,
      trigger_signals: triggerSignals,
      last_triggered_at: new Date().toISOString(),
    })
  }

  if (presenceId) {
    const { data: pres } = await supabase.from('identity_presences').select('captcha_count_24h, captcha_count_reset_at').eq('id', presenceId).single()
    const resetAt = (pres as any)?.captcha_count_reset_at ? new Date((pres as any).captcha_count_reset_at) : null
    const now = new Date()
    let count = (pres as any)?.captcha_count_24h ?? 0
    if (!resetAt || now.getTime() - resetAt.getTime() > CAPTCHA_COUNT_WINDOW_MS) {
      count = 0
    }
    count += 1
    const cooldownUntil = count >= 2 ? new Date(now.getTime() + CAPTCHA_COOLDOWN_HOURS * 60 * 60 * 1000) : null
    await supabase
      .from('identity_presences')
      .update({
        captcha_count_24h: count,
        captcha_count_reset_at: count === 1 ? now.toISOString() : (pres as any)?.captcha_count_reset_at,
        captcha_cooldown_until: cooldownUntil?.toISOString() ?? null,
        updated_at: now.toISOString(),
      })
      .eq('id', presenceId)
    await recordAccessEvent({ presenceId, domain, eventType: 'captcha_seen', detail: { action, count } })
  }
}

/**
 * B4: Check if presence is in captcha cooldown. Do not run proactive renewals until cooldown ends.
 */
export async function isPresenceInCaptchaCooldown(presenceId: string): Promise<boolean> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('identity_presences')
    .select('captcha_cooldown_until')
    .eq('id', presenceId)
    .single()
  const until = (data as any)?.captcha_cooldown_until
  if (!until) return false
  return new Date(until) > new Date()
}

/**
 * Get captcha probability for domain + action.
 */
export async function getCaptchaProbability(
  domain: string,
  action: string
): Promise<number> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('challenge_patterns')
    .select('challenge_frequency')
    .eq('domain', domain)
    .eq('action', action)
    .single()

  return parseFloat((data as any)?.challenge_frequency ?? 0)
}

/**
 * If captcha probability rises: slow actions, insert wait, change navigation path, split actions across time.
 */
export async function shouldAvoidCaptcha(
  domain: string,
  action: string
): Promise<{ avoid: boolean; delayMs?: number; changePath?: boolean; splitActions?: boolean }> {
  const probability = await getCaptchaProbability(domain, action)

  if (probability < HIGH_FREQUENCY_THRESHOLD) {
    return { avoid: false }
  }

  const delayMs = probability > 0.5 ? ACTION_DELAY_MS * 2 : ACTION_DELAY_MS
  const changePath = probability > PATH_CHANGE_THRESHOLD
  const splitActions = probability > 0.7

  return { avoid: true, delayMs, changePath, splitActions }
}

/**
 * Apply captcha avoidance strategy: delay, path change, action splitting.
 */
export async function applyCaptchaAvoidance(
  domain: string,
  action: string,
  originalPath: string[]
): Promise<{ adjustedPath: string[]; delayBeforeAction: number }> {
  const strategy = await shouldAvoidCaptcha(domain, action)

  if (!strategy.avoid) {
    return { adjustedPath: originalPath, delayBeforeAction: 0 }
  }

  let adjustedPath = [...originalPath]
  let delayBeforeAction = strategy.delayMs ?? 0

  if (strategy.changePath && originalPath.length > 1) {
    adjustedPath = [originalPath[0], originalPath[originalPath.length - 1]]
  }

  if (strategy.splitActions && originalPath.length > 2) {
    adjustedPath = [originalPath[0]]
    delayBeforeAction += ACTION_DELAY_MS
  }

  return { adjustedPath, delayBeforeAction }
}
