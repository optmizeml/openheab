'use client'

/**
 * Client-side analytics helpers
 * 
 * No external SDKs - internal tracking only
 */

import { getSessionId, type UserEventType } from './types'

/**
 * Track event from client
 */
export async function trackClientEvent(
  event: UserEventType,
  userId?: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  const sessionId = getSessionId()
  
  try {
    await fetch('/api/analytics/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event,
        sessionId,
        userId,
        metadata,
      }),
    })
  } catch (error) {
    // Silently fail - analytics should never break the app
    console.error('Failed to track event:', error)
  }
}

/**
 * Hook for tracking page views
 */
export function usePageView(page: string, userId?: string) {
  if (typeof window === 'undefined') return
  
  // Track landing view
  if (page === '/landing' || page === '/') {
    trackClientEvent('landing_viewed', userId)
  }
}
