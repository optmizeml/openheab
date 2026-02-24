'use client'

/**
 * ExecutionOS — Copy reference block. Minimal client JS for copy only.
 */

import { useState, useCallback } from 'react'

export function CopyBlock({
  label = 'Reference',
  value,
  compact = true,
}: {
  label?: string
  value: string
  compact?: boolean
}) {
  const [copied, setCopied] = useState(false)

  const copy = useCallback(() => {
    navigator.clipboard.writeText(value).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }, [value])

  return (
    <div className="rounded border border-slate-200 bg-slate-50 p-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-slate-500">{label}</span>
        <button
          type="button"
          onClick={copy}
          className="text-xs text-slate-600 underline focus:outline-none"
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre
        className={`mt-1 overflow-x-auto text-slate-800 ${compact ? 'text-xs font-mono break-all' : 'text-sm'}`}
      >
        {value}
      </pre>
    </div>
  )
}
