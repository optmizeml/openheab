/**
 * V11 — Growth Analytics Helper (Client)
 * Tracks landing page events without cookies or PII
 */

export type LandingEventType =
  | 'landing_try_free_clicked'
  | 'landing_see_how_clicked'
  | 'landing_go_pro_clicked'
  | 'landing_share_copied'
  | 'landing_page_viewed'

/**
 * Track landing page event
 */
export async function trackLandingEvent(eventType: LandingEventType, source: string = 'landing_page'): Promise<void> {
  try {
    await fetch('/api/internal/growth/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event_type: eventType,
        source,
        ts: new Date().toISOString(),
      }),
    }).catch(() => {
      // Silently fail - analytics should never break the page
    })
  } catch {
    // Silently fail
  }
}
