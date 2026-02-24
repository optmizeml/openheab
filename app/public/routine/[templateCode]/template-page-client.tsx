'use client'

import { useEffect } from 'react'

export function TemplatePageClient({ templateCode }: { templateCode: string }) {
  useEffect(() => {
    fetch('/api/metrics/template-event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: templateCode, event_type: 'viewed' }),
    }).catch(() => {})
  }, [templateCode])
  return null
}
