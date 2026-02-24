/**
 * ExecutionOS V5.2 — Share modal. Public link, copy ref, social share buttons, embed badge.
 */

'use client'

import { useState } from 'react'
import { formatReference } from '@/lib/brand/reference-scheme'

function baseUrl(): string {
  if (typeof window !== 'undefined' && window.location?.origin) return window.location.origin
  return ''
}

export function ShareModal({
  executionEventId,
  onClose,
}: {
  executionEventId: string
  onClose: () => void
}) {
  const [copied, setCopied] = useState<'ref' | 'link' | 'embed' | null>(null)
  const publicLink = `${baseUrl()}/public/v/${executionEventId}`
  const ref = formatReference(executionEventId)
  const embedSnippet = `<div data-ref="${executionEventId}" data-executionos-badge="verified"></div><script src="${baseUrl()}/embed.js"></script>`

  const handleCopy = (type: 'ref' | 'link' | 'embed', text: string) => {
    void navigator.clipboard.writeText(text)
    setCopied(type)
    setTimeout(() => setCopied(null), 2000)
    // V5.2: Track share link copied
    void fetch('/api/metrics/share-copied', { method: 'POST', body: JSON.stringify({ type }) }).catch(() => {})
  }

  const slackUrl = `https://slack.com/intent/tweet?url=${encodeURIComponent(publicLink)}`
  const xUrl = `https://twitter.com/intent/tweet?url=${encodeURIComponent(publicLink)}&text=${encodeURIComponent('Verified operational outcome')}`

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={onClose}>
      <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-medium text-slate-900 mb-4">Share outcome</h2>
        
        <div className="space-y-3">
          <div>
            <label className="text-xs text-slate-500 mb-1 block">Public link</label>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={publicLink}
                className="flex-1 rounded border border-slate-300 px-2 py-1.5 text-xs font-mono"
              />
              <button
                type="button"
                onClick={() => handleCopy('link', publicLink)}
                className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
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
                className="flex-1 rounded border border-slate-300 px-2 py-1.5 text-xs font-mono"
              />
              <button
                type="button"
                onClick={() => handleCopy('ref', ref)}
                className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                {copied === 'ref' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <a
              href={slackUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 rounded border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 text-center no-underline"
            >
              Share to Slack
            </a>
            <a
              href={xUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 rounded border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 text-center no-underline"
            >
              Share to X
            </a>
          </div>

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
                className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                {copied === 'embed' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
        >
          Close
        </button>
      </div>
    </div>
  )
}
