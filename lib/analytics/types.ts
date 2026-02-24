/**
 * Analytics types and client-safe helpers
 * No server imports - safe to use from 'use client' components
 */

export type FunnelEvent =
  | 'landing_viewed'
  | 'connect_clicked'
  | 'account_connected'
  | 'risk_signals_seen'
  | 'first_guard_created'
  | 'first_action_completed'
  | 'first_value_seen'
  | 'continue_clicked'
  | 'payment_started'
  | 'payment_completed'

export type HesitationEvent =
  | 'faq_opened'
  | 'left_during_connect'
  | 'left_after_risk'
  | 'guard_suggestion_ignored'
  | 'pricing_viewed_multiple_times'

export type SessionMarkerEvent =
  | 'connect_started'
  | 'connect_failed'
  | 'risk_displayed'
  | 'needs_you_triggered'
  | 'action_undone'

export type CoverageEvent =
  | 'suggestion_shown'
  | 'suggestion_clicked'
  | 'surface_connected'
  | 'guard_activated_from_suggestion'
  | 'coverage_expanded'
  | 'coverage_suggestions_viewed'

export type UserEventType = FunnelEvent | HesitationEvent | SessionMarkerEvent | CoverageEvent

export interface UserEvent {
  id: string
  userId?: string
  sessionId: string
  event: UserEventType
  metadata?: Record<string, unknown>
  createdAt: string
}

/**
 * Get session ID (client-safe; creates if doesn't exist)
 */
export function getSessionId(): string {
  if (typeof window === 'undefined') {
    return 'server-session'
  }

  let sessionId = sessionStorage.getItem('analytics_session_id')
  if (!sessionId) {
    sessionId = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    sessionStorage.setItem('analytics_session_id', sessionId)
  }
  return sessionId
}
