'use client'

/**
 * Calm design — Collapsible explanation. reason_statement ≤140 chars. Level-based.
 */

import { useState } from 'react'

export function ExplanationBlock({
  reason_statement,
  what,
  why,
  next,
  responsibility,
  level = 'info',
}: {
  reason_statement?: string | null
  what?: string | null
  why?: string | null
  next?: string | null
  responsibility?: string | null
  level?: 'info' | 'warn' | 'error'
}) {
  const [open, setOpen] = useState(false)
  const hasDetails = !!(what || why || next || responsibility)
  const border =
    level === 'error'
      ? 'border-red-200 bg-red-50'
      : level === 'warn'
        ? 'border-amber-200 bg-amber-50'
        : 'border-slate-200 bg-slate-50'

  return (
    <div className={`rounded border p-3 ${border}`}>
      <p className="text-sm text-slate-800">
        {reason_statement && reason_statement.length > 140
          ? reason_statement.slice(0, 140) + '…'
          : reason_statement ?? 'No explanation.'}
      </p>
      {hasDetails && (
        <>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="mt-2 text-xs text-slate-600 underline focus:outline-none"
          >
            {open ? 'Hide' : 'Show'} details
          </button>
          {open && (
            <div className="mt-2 space-y-1 text-xs text-slate-600">
              {what ? <p><span className="font-medium">What:</span> {what}</p> : null}
              {why ? <p><span className="font-medium">Why:</span> {why}</p> : null}
              {next ? <p><span className="font-medium">Next:</span> {next}</p> : null}
              {responsibility ? <p><span className="font-medium">Responsibility:</span> {responsibility}</p> : null}
            </div>
          )}
        </>
      )}
    </div>
  )
}
