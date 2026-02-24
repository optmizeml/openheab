'use client'

/**
 * V13.1 — Fire onboarding_viewed when operator loads and user has zero successes (once per load).
 */

import { useEffect, useRef } from 'react'

export function V13_1OnboardingViewed({ active }: { active: boolean }) {
  const didFire = useRef(false)

  useEffect(() => {
    if (!active || didFire.current || typeof window === 'undefined') return
    didFire.current = true
    fetch('/api/metrics/onboarding-event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventType: 'onboarding_viewed' }),
    }).catch(() => {})
  }, [active])

  return null
}
