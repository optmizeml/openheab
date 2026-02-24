'use client'

/**
 * Single approval card. Summary ≤80, why ≤120. Primary: "Fix it" when suggest_autofix or routine_action_required, else "Approve". Secondary: "Not now".
 * Calls existing approve/deny routes. Min 44px buttons.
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

interface ApprovalInlineCardProps {
  approval: ApprovalInlineItem
  orgId: string
  onResolved?: () => void
}

export function ApprovalInlineCard({ approval, orgId, onResolved }: ApprovalInlineCardProps) {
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
    <div className="mb-4 rounded-lg border border-slate-200 bg-white p-4">
      <p className="text-sm font-medium text-slate-900 mb-1">{summary}</p>
      <p className="text-xs text-slate-600 mb-4">{why}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={handleApprove}
          disabled={processing}
          className="min-h-[44px] min-w-[44px] rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 touch-manipulation"
        >
          {primaryLabel}
        </button>
        <button
          type="button"
          onClick={handleDeny}
          disabled={processing}
          className="min-h-[44px] min-w-[44px] rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 touch-manipulation"
        >
          Not now
        </button>
      </div>
    </div>
  )
}
