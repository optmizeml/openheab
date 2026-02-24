/**
 * V11 — Copy Reference Block Component
 * Shows executionos://ref link with copy button
 */

'use client'

import { useState } from 'react'

interface CopyReferenceBlockProps {
  reference: string
  label?: string
}

export function CopyReferenceBlock({ reference, label = 'Reference' }: CopyReferenceBlockProps) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(reference)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
      
      // Track share copied event
      fetch('/api/internal/growth/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event_type: 'landing_share_copied',
          source: 'landing_page',
        }),
      }).catch(() => {})
    } catch {
      // Fallback for browsers without clipboard API
    }
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-xs text-slate-600 mb-1">{label}</p>
          <code className="text-sm text-slate-900 font-mono break-all">{reference}</code>
        </div>
        <button
          onClick={handleCopy}
          className="flex-shrink-0 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 transition-colors"
          aria-label="Copy reference"
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
    </div>
  )
}
