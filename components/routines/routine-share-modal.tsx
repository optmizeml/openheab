'use client'

import { useState, useCallback } from 'react'

const ROUTINE_LABELS: Record<string, string> = {
  inbox_clean: 'Clean inbox',
  billing_alignment: 'Check billing access',
  ticket_closure: 'Close stale tickets',
  dev_check: 'Check failing tests',
  custom: 'Routine',
}

export function RoutineShareModal({
  orgId,
  routineId,
  routineType,
  onClose,
}: {
  orgId: string
  routineId: string
  routineType: string
  onClose: () => void
}) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ template_code: string; share_url: string } | null>(null)

  const handleShare = useCallback(async () => {
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      const res = await fetch(`/api/org/${orgId}/routines/${routineId}/share`, { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error ?? 'Could not create share link')
        return
      }
      setResult({ template_code: data.template_code, share_url: data.share_url })
    } catch {
      setError('Something went wrong')
    } finally {
      setLoading(false)
    }
  }, [orgId, routineId])

  const copyLink = useCallback(() => {
    if (!result?.share_url) return
    void navigator.clipboard.writeText(result.share_url)
  }, [result?.share_url])

  const copyCode = useCallback(() => {
    if (!result?.template_code) return
    void navigator.clipboard.writeText(result.template_code)
  }, [result?.template_code])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" onClick={onClose}>
      <div
        className="bg-white rounded-xl shadow-lg max-w-sm w-full p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-medium text-slate-900">Share routine</h2>
        <p className="text-sm text-slate-500 mt-1">
          {ROUTINE_LABELS[routineType] ?? routineType}
        </p>
        {!result ? (
          <>
            <button
              type="button"
              onClick={handleShare}
              disabled={loading}
              className="mt-4 w-full min-h-[44px] rounded-lg bg-slate-900 text-white text-sm font-medium disabled:opacity-50"
            >
              {loading ? 'Creating link…' : 'Create share link'}
            </button>
            {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
          </>
        ) : (
          <>
            <p className="mt-3 text-xs text-slate-500">
              This shares a reusable setup. It does not share your accounts.
            </p>
            <div className="mt-3 flex flex-col gap-2">
              <button
                type="button"
                onClick={copyLink}
                className="min-h-[44px] px-4 rounded-lg border border-slate-200 text-sm font-medium text-slate-700"
              >
                Copy link
              </button>
              <button
                type="button"
                onClick={copyCode}
                className="min-h-[44px] px-4 rounded-lg border border-slate-200 text-sm font-medium text-slate-700"
              >
                Copy short code
              </button>
            </div>
          </>
        )}
        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full min-h-[44px] rounded-lg border border-slate-200 text-sm text-slate-600"
        >
          Close
        </button>
      </div>
    </div>
  )
}
