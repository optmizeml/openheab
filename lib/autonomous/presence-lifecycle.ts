/**
 * ZERO-TOUCH HARDENING — B1: Presence lifecycle machine
 * Explicit transitions. Do NOT jump directly to broken from one event unless severe.
 */

import { createClient } from '@/lib/supabase/server'
import type { RiskState } from './types'
import { recordAccessEvent } from './access-events'

const SEVERE_FAILURE_THRESHOLD = 3

/**
 * Transition presence risk state. Invariants:
 * healthy -> aging -> fragile -> broken
 * broken -> reconnect_required (ask_user) -> healthy
 */
export async function transitionPresenceRiskState(
  presenceId: string,
  domain: string,
  event: {
    loginRequired?: boolean
    captchaTriggered?: boolean
    mfaRequired?: boolean
    seamless?: boolean
    multiFailure?: boolean
  },
  runId?: string
): Promise<RiskState> {
  const supabase = await createClient()
  const { data: presence } = await supabase
    .from('identity_presences')
    .select('*')
    .eq('id', presenceId)
    .single()

  if (!presence) throw new Error(`Presence ${presenceId} not found`)

  const current: RiskState = (presence as any).risk_state ?? 'healthy'
  let next: RiskState = current

  if (event.seamless) {
    if (current === 'fragile') next = 'aging'
    else if (current === 'aging') next = 'healthy'
  } else if (event.loginRequired) {
    if (current === 'healthy' || current === 'aging') next = 'fragile'
    else if (event.multiFailure) next = 'broken'
  } else if (event.captchaTriggered) {
    if (current === 'healthy') next = 'aging'
  } else if (event.mfaRequired) {
    // no state change; aging/fragile handled by other events
  }

  if (event.multiFailure && current === 'fragile') next = 'broken'

  if (next !== current) {
    await supabase
      .from('identity_presences')
      .update({ risk_state: next, updated_at: new Date().toISOString() })
      .eq('id', presenceId)
  }

  return next
}

/**
 * Mark reconnect_required after user completes guided reconnect; then transition to healthy.
 */
export async function markReconnectCompleted(presenceId: string, domain: string): Promise<void> {
  const supabase = await createClient()
  await supabase
    .from('identity_presences')
    .update({ risk_state: 'healthy', updated_at: new Date().toISOString() })
    .eq('id', presenceId)
  await recordAccessEvent({ presenceId, domain, eventType: 'ask_user_triggered', detail: { action: 'reconnect_completed' } })
}
