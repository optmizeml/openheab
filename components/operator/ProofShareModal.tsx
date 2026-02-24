'use client'

/**
 * V13.1 — Proof share modal. Public link, copy ref (openheab://ref), Share to X, embed snippet.
 * Never auto-open more than once per session. No org_id leak.
 */

import { useState, useEffect } from 'react'
import { formatReference } from '@/lib/brand/reference-scheme'

const SESSION_KEY = 'v13_1_proof_modal_opened'

function baseUrl(): string {
  if (typeof window !== 'undefined' && window.location?.origin) return window.location.origin
  return ''
}

export function ProofShareModal({
  executionEventId,
  onClose,
}: {
  executionEventId: string
  onClose: () => void
}) {
  const [copied, setCopied] = useState<'ref' | 'link' | 'embed' | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const opened = sessionStorage.getItem(SESSION_KEY)
    if (!opened) {
      sessionStorage.setItem(SESSION_KEY, '1')
      fetch('/api/metrics/onboarding-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventType: 'proof_modal_opened' }),
      }).catch(() => {})
    }
  }, [])

  const publicLink = `${baseUrl()}/public/v/${executionEventId}`
  const ref = formatReference(executionEventId)
  const embedSnippet = `<div data-ref="${executionEventId}" data-executionos-badge="verified"></div><script src="${baseUrl()}/embed.js"></script>`
  const xUrl = `https://twitter.com/intent/tweet?url=${encodeURIComponent(publicLink)}&text=${encodeURIComponent('Verified by OpenHeab')}`

  const handleCopy = (type: 'ref' | 'link' | 'embed', text: string) => {
    void navigator.clipboard.writeText(text)
    setCopied(type)
    setTimeout(() => setCopied(null), 2000)
    fetch('/api/metrics/onboarding-event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventType: 'proof_shared' }),
    }).catch(() => {})
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={onClose}>
      <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4 shadow-lg" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-medium text-slate-900 mb-4">Share proof</h2>
        <p className="text-xs text-slate-500 mb-4">This does not share your accounts.</p>

        <div className="space-y-3">
          <div>
            <label className="text-xs text-slate-500 mb-1 block">Public link</label>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={publicLink}
                className="flex-1 rounded border border-slate-300 px-2 py-1.5 text-xs font-mono min-h-[44px]"
              />
              <button
                type="button"
                onClick={() => handleCopy('link', publicLink)}
                className="rounded border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 min-h-[44px]"
              >
                {copied === 'link' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-500 mb-1 block">Reference</label>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={ref}
                className="flex-1 rounded border border-slate-300 px-2 py-1.5 text-xs font-mono min-h-[44px]"
              />
              <button
                type="button"
                onClick={() => handleCopy('ref', ref)}
                className="rounded border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 min-h-[44px]"
              >
                {copied === 'ref' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <a
            href={xUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="block rounded border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 text-center min-h-[44px]"
          >
            Share to X
          </a>

          <div>
            <label className="text-xs text-slate-500 mb-1 block">Embed badge</label>
            <div className="flex gap-2">
              <textarea
                readOnly
                value={embedSnippet}
                rows={2}
                className="flex-1 rounded border border-slate-300 px-2 py-1.5 text-xs font-mono"
              />
              <button
                type="button"
                onClick={() => handleCopy('embed', embedSnippet)}
                className="rounded border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 min-h-[44px]"
              >
                {copied === 'embed' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 min-h-[44px]"
        >
          Close
        </button>
      </div>
    </div>
  )
}
