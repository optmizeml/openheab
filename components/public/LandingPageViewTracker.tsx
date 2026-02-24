/**
 * V11 — Landing Page View Tracker (Client)
 * Tracks page view on mount
 */

'use client'

import { useEffect } from 'react'
import { trackLandingEvent } from '@/lib/analytics/growth'

interface LandingPageViewTrackerProps {
  variant: 'a' | 'b'
}

export function LandingPageViewTracker({ variant }: LandingPageViewTrackerProps) {
  useEffect(() => {
    trackLandingEvent('landing_page_viewed', `landing_page_v${variant}`)
  }, [variant])

  return null
}
