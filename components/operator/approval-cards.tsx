/**
 * ExecutionOS V5.1 — Approval cards. Summary ≤80, why ≤120, next ≤120. Approve / Not now. No tables, calm copy.
 */

'use client'

import { useState } from 'react'
import { getApprovalMicrocopy } from '@/lib/operator/approval-microcopy'

export interface OperatorApprovalItem {
  id: string
  subject_type: string
  approval_type: string
  reason_statement: string
  explanation?: { what?: string; why?: string; next?: string; responsibility?: string }
  requested_action_family?: string
}

export function ApprovalCards({
  approvals,
  orgId,
  isGrowthOrHigher,
}: {
  approvals: OperatorApprovalItem[]
  orgId: string
  isGrowthOrHigher?: boolean
}) {
  const [processing, setProcessing] = useState<Set<string>>(new Set())
  const [removed, setRemoved] = useState<Set<string>>(new Set())
  const [authorityNote, setAuthorityNote] = useState(false)

  const handleApprove = async (approval: OperatorApprovalItem) => {
    setProcessing((prev) => new Set(prev).add(approval.id))
    try {
      const res = await fetch(`/api/org/${orgId}/operator/approvals/${approval.id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      })
      const data = (await res.json()) as {
        ok?: boolean
        redirect_url?: string | null
        authority_compression_applied?: boolean
      }
      if (!res.ok) throw new Error('Approve failed')
      setRemoved((prev) => new Set(prev).add(approval.id))
      if (data.authority_compression_applied && isGrowthOrHigher) {
        setAuthorityNote(true)
      }
      if (data.redirect_url) {
        window.location.href = data.redirect_url
      } else if (data.authority_compression_applied && isGrowthOrHigher) {
        // Show note briefly then refresh list
        setTimeout(() => window.location.reload(), 1500)
      } else {
        window.location.reload()
      }
    } catch {
      setProcessing((prev) => {
        const next = new Set(prev)
        next.delete(approval.id)
        return next
      })
    }
  }

  const handleDeny = async (approvalId: string) => {
    setProcessing((prev) => new Set(prev).add(approvalId))
    try {
      const res = await fetch(`/api/org/${orgId}/operator/approvals/${approvalId}/deny`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      })
      if (!res.ok) throw new Error('Deny failed')
      setRemoved((prev) => new Set(prev).add(approvalId))
      window.location.reload()
    } catch {
      setProcessing((prev) => {
        const next = new Set(prev)
        next.delete(approvalId)
        return next
      })
    }
  }

  const list = approvals.filter((a) => !removed.has(a.id))
  const routineFirst = ['suggest_autofix', 'routine_action_required', 'enable_routine', 'clarify_routine']
  const autofixFirst = [...list].sort((a, b) => {
    const ai = routineFirst.indexOf(a.approval_type)
    const bi = routineFirst.indexOf(b.approval_type)
    if (ai !== -1 && bi === -1) return -1
    if (ai === -1 && bi !== -1) return 1
    return ai - bi
  })
  if (list.length === 0) {
    return authorityNote ? (
      <div className="rounded-lg border border-emerald-200 bg-emerald-50/80 p-3 text-sm text-slate-800">
        Pack activated. I&apos;ll handle this daily.
      </div>
    ) : null
  }

  return (
    <ul className="space-y-3" role="list">
      {authorityNote && (
        <li className="rounded-lg border border-emerald-200 bg-emerald-50/80 p-3 text-sm text-slate-800">
          Pack activated. I&apos;ll handle this daily.
        </li>
      )}
      {autofixFirst.map((approval) => {
        const copy = getApprovalMicrocopy(
          approval.approval_type,
          approval.reason_statement,
          approval.explanation
        )
        const primaryLabel =
          approval.approval_type === 'suggest_autofix' || approval.approval_type === 'routine_action_required'
            ? 'Fix it'
            : approval.approval_type === 'enable_routine'
              ? 'Turn on'
              : 'Approve'
        return (
          <li
            key={approval.id}
            className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
          >
            <p className="text-sm font-semibold text-slate-900 mb-1 line-clamp-2">{copy.summary}</p>
            <p className="text-sm text-slate-600 mb-3 line-clamp-2">{copy.why}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleApprove(approval)}
                disabled={processing.has(approval.id)}
                className="min-h-[44px] min-w-[44px] rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {processing.has(approval.id) ? '…' : primaryLabel}
              </button>
              <button
                type="button"
                onClick={() => handleDeny(approval.id)}
                disabled={processing.has(approval.id)}
                className="min-h-[44px] rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-500 hover:bg-slate-50 disabled:opacity-50"
              >
                Not now
              </button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
