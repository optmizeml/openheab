'use client'

/**
 * V13 — Proof page share bar: "View how this works", Share to X, Copy ref.
 * Uses openheab://ref for display/copy. Tracks proof_page_viewed, proof_share_clicked, proof_landing_click.
 */

import { useCallback, useState, useEffect } from 'react'
import { formatReference } from '@/lib/brand/reference-scheme'

function track(eventType: 'proof_page_viewed' | 'proof_share_clicked' | 'proof_landing_click') {
  const base = typeof window !== 'undefined' ? window.location.origin : ''
  fetch(`${base}/api/metrics/proof-event`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ eventType }),
  }).catch(() => {})
}

export function ProofShareBar({ executionEventId }: { executionEventId: string }) {
  const [copied, setCopied] = useState(false)
  const refUrl = formatReference(executionEventId)

  useEffect(() => {
    track('proof_page_viewed')
  }, [])
  const landingUrl = '/public/landing'
  const shareText = `Verified execution proof — OpenHeab`
  const shareUrl = typeof window !== 'undefined' ? `${window.location.origin}/public/v/${executionEventId}` : ''

  const copyRef = useCallback(() => {
    navigator.clipboard?.writeText(refUrl).then(() => {
      setCopied(true)
      track('proof_share_clicked')
      setTimeout(() => setCopied(false), 2000)
    })
  }, [refUrl])

  const twitterIntent = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`

  return (
    <div className="flex flex-wrap items-center gap-3 mt-6 pt-6 border-t border-slate-200">
      <a
        href={landingUrl}
        onClick={() => track('proof_landing_click')}
        className="text-sm text-slate-600 hover:text-slate-900 underline"
      >
        View how this works
      </a>
      <a
        href={twitterIntent}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => track('proof_share_clicked')}
        className="text-sm text-slate-600 hover:text-slate-900"
      >
        Share to X
      </a>
      <button
        type="button"
        onClick={copyRef}
        className="text-sm text-slate-600 hover:text-slate-900 underline"
      >
        {copied ? 'Copied' : 'Copy reference'}
      </button>
    </div>
  )
}
