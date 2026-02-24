'use client'

/**
 * V13.1 — Fire connect_completed when user lands with ?connected= (after OAuth).
 * Fires once, then cleans URL so we do not double-fire.
 */

import { useEffect, useRef } from 'react'

export function V13_1ConnectCompleted({ connected }: { connected?: string }) {
  const didFire = useRef(false)

  useEffect(() => {
    if (didFire.current || typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const value = connected ?? params.get('connected')
    if (!value) return
    didFire.current = true
    fetch('/api/metrics/onboarding-event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventType: 'connect_completed' }),
    }).catch(() => {})

    if (!connected && params.has('connected')) {
      params.delete('connected')
      const next = params.toString()
      const url = next ? `${window.location.pathname}?${next}` : window.location.pathname
      window.history.replaceState({}, '', url)
    }
  }, [connected])

  return null
}
