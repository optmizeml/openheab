'use client'

import { formatReference } from '@/lib/brand/reference-scheme'

export function PublicVerificationCopyRef({ executionEventId }: { executionEventId: string }) {
  const ref = formatReference(executionEventId)

  return (
    <div className="rounded border border-slate-200 p-2">
      <p className="text-xs text-slate-500 mb-1">Reference</p>
      <button
        type="button"
        onClick={() => void navigator.clipboard.writeText(ref)}
        className="text-sm font-mono text-slate-800 bg-transparent border-none cursor-pointer underline hover:no-underline"
      >
        Copy reference
      </button>
    </div>
  )
}
