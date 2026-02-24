'use client'

/**
 * V13.9 — One-tap approval row. Bold summary (≤80), one why (≤120).
 * Primary full-width ≥44px; "Not now" as text button ≥44px. No IDs on screen.
 */

import { useState } from 'react'
import { getApprovalMicrocopy } from '@/lib/operator/approval-microcopy'

function truncate(s: string, max: number): string {
  if (s.length <= max) return s
  return s.slice(0, max - 3) + '...'
}

export interface ApprovalInlineItem {
  id: string
  subject_type: string
  approval_type: string
  reason_statement: string
  explanation?: { what?: string; why?: string; next?: string }
  requested_action_family?: string
}

interface ApprovalInlineRowProps {
  approval: ApprovalInlineItem
  orgId: string
  onResolved?: () => void
}

export function ApprovalInlineRow({ approval, orgId, onResolved }: ApprovalInlineRowProps) {
  const [processing, setProcessing] = useState(false)

  const copy = getApprovalMicrocopy(
    approval.approval_type,
    approval.reason_statement,
    approval.explanation
  )
  const summary = truncate(copy.summary, 80)
  const why = truncate(copy.why, 120)

  const primaryLabel =
    approval.approval_type === 'suggest_autofix' || approval.approval_type === 'routine_action_required'
      ? 'Fix it'
      : approval.approval_type === 'enable_routine'
        ? 'Turn on'
        : 'Approve'

  const handleApprove = async () => {
    setProcessing(true)
    try {
      const res = await fetch(`/api/org/${orgId}/operator/approvals/${approval.id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      })
      const data = (await res.json()) as { ok?: boolean; redirect_url?: string | null }
      if (!res.ok) throw new Error('Approve failed')
      if (data.redirect_url) {
        window.location.href = data.redirect_url
      } else {
        onResolved?.()
        window.location.reload()
      }
    } catch {
      setProcessing(false)
    }
  }

  const handleDeny = async () => {
    setProcessing(true)
    try {
      const res = await fetch(`/api/org/${orgId}/operator/approvals/${approval.id}/deny`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      })
      if (!res.ok) throw new Error('Deny failed')
      onResolved?.()
      window.location.reload()
    } catch {
      setProcessing(false)
    }
  }

  return (
    <div className="py-3">
      <p className="text-sm font-semibold text-slate-900 mb-1">{summary}</p>
      <p className="text-xs text-slate-600 mb-3">{why}</p>
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={handleApprove}
          disabled={processing}
          className="w-full min-h-[44px] rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 touch-manipulation"
        >
          {primaryLabel}
        </button>
        <button
          type="button"
          onClick={handleDeny}
          disabled={processing}
          className="w-full min-h-[44px] text-sm font-medium text-slate-600 underline hover:text-slate-800 disabled:opacity-50 touch-manipulation"
        >
          Not now
        </button>
      </div>
    </div>
  )
}
