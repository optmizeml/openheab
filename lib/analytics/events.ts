import 'server-only'

/**
 * ACTIVATION ANALYTICS (server-only)
 *
 * Track user decisions, not page visits
 * Understand where users hesitate before activation
 */

import { createClient } from '@/lib/supabase/server'
import type { FunnelEvent, UserEventType } from './types'

export type { UserEventType, UserEvent } from './types'
export { getSessionId } from './types'

/**
 * Track a user event
 * PHASE 1 & 2 & 5: Core funnel, hesitation, and session markers
 */
export async function trackEvent(
  event: UserEventType,
  sessionId: string,
  userId?: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  const supabase = await createClient()

  await supabase.from('user_events').insert({
    user_id: userId || null,
    session_id: sessionId,
    event,
    metadata: metadata || {},
  })

  // PHASE 3: Update time to value if relevant events
  if (userId && (event === 'account_connected' || event === 'first_action_completed')) {
    await updateTimeToValue(userId, event)
  }
}

/**
 * PHASE 3: Update time to value metric
 */
async function updateTimeToValue(userId: string, event: FunnelEvent): Promise<void> {
  const supabase = await createClient()

  const { data: metric } = await supabase
    .from('activation_metrics')
    .select('*')
    .eq('user_id', userId)
    .single()

  const now = new Date()

  if (!metric) {
    if (event === 'account_connected') {
      await supabase.from('activation_metrics').insert({
        user_id: userId,
        account_connected_at: now.toISOString(),
      })
    }
  } else {
    if (event === 'account_connected' && !metric.account_connected_at) {
      await supabase
        .from('activation_metrics')
        .update({
          account_connected_at: now.toISOString(),
          updated_at: now.toISOString(),
        })
        .eq('user_id', userId)
    } else if (event === 'first_action_completed' && !metric.first_action_completed_at) {
      const accountConnectedAt = metric.account_connected_at
        ? new Date(metric.account_connected_at)
        : null

      if (accountConnectedAt) {
        const secondsToValue = Math.floor((now.getTime() - accountConnectedAt.getTime()) / 1000)

        await supabase
          .from('activation_metrics')
          .update({
            first_action_completed_at: now.toISOString(),
            seconds_to_value: secondsToValue,
            updated_at: now.toISOString(),
          })
          .eq('user_id', userId)
      }
    }
  }
}

/**
 * Get user's activation metric
 */
export async function getUserActivationMetric(userId: string): Promise<{
  secondsToValue?: number
  accountConnectedAt?: string
  firstActionCompletedAt?: string
} | null> {
  const supabase = await createClient()

  const { data } = await supabase
    .from('activation_metrics')
    .select('*')
    .eq('user_id', userId)
    .single()

  if (!data) {
    return null
  }

  return {
    secondsToValue: data.seconds_to_value || undefined,
    accountConnectedAt: data.account_connected_at || undefined,
    firstActionCompletedAt: data.first_action_completed_at || undefined,
  }
}
