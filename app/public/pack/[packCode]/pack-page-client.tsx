'use client'

import { useEffect } from 'react'

export function PackPageClient({ packCode }: { packCode: string }) {
  useEffect(() => {
    const by = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('by') : null
    fetch('/api/metrics/pack-event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: packCode, event_type: 'viewed', ...(by ? { by } : {}) }),
    }).catch(() => {})
  }, [packCode])
  return null
}
