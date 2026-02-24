'use client'

/**
 * V13.9 — Exactly one "next best step". Subtle "Next step" label. No card-heavy borders.
 */

import Link from 'next/link'
import type { GoalStatusRow } from '@/lib/goals/goal-status'
import type { PendingApprovalRow } from '@/lib/operator/approvals'
import { ApprovalInlineRow } from './ApprovalInlineRow'
import { ConnectInlineButtons } from './ConnectInlineButtons'

interface DecisionCardProps {
  firstApproval: PendingApprovalRow | null
  firstGoal: GoalStatusRow | null
  connectPrompt: boolean
  orgId: string
  connectCtaUrl?: string
  connectPendingCommand?: string
  onApprovalResolved?: () => void
}

export function DecisionCard({
  firstApproval,
  firstGoal,
  connectPrompt,
  orgId,
  connectCtaUrl,
  connectPendingCommand,
  onApprovalResolved,
}: DecisionCardProps) {
  if (firstApproval) {
    return (
      <section className="pt-2" aria-label="Next step">
        <span className="text-xs text-slate-500">Next step</span>
        <ApprovalInlineRow
          approval={{
            id: firstApproval.id,
            subject_type: firstApproval.subject_type,
            approval_type: firstApproval.approval_type,
            reason_statement: firstApproval.reason_statement,
            explanation: firstApproval.explanation,
            requested_action_family: firstApproval.requested_action_family,
          }}
          orgId={orgId}
          onResolved={onApprovalResolved}
        />
      </section>
    )
  }

  if (firstGoal && (firstGoal.state === 'awaiting_approval' || firstGoal.state === 'repairing')) {
    return (
      <section className="pt-2" aria-label="Next step">
        <span className="text-xs text-slate-500">Next step</span>
        <div className="py-3">
          <p className="text-sm font-semibold text-slate-900 mb-1">
            {firstGoal.description ?? firstGoal.goal_type ?? 'Goal'}
          </p>
          <Link
            href="/approvals"
            className="inline-block w-full min-h-[44px] rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 touch-manipulation text-center"
          >
            Resolve
          </Link>
        </div>
      </section>
    )
  }

  if (connectPrompt && connectCtaUrl) {
    return (
      <section className="pt-2" aria-label="Next step">
        <span className="text-xs text-slate-500">Next step</span>
        <ConnectInlineButtons ctaUrl={connectCtaUrl} pendingCommand={connectPendingCommand} />
      </section>
    )
  }

  if (connectPrompt) {
    return (
      <section className="pt-2" aria-label="Next step">
        <span className="text-xs text-slate-500">Next step</span>
        <div className="py-3">
          <p className="text-sm text-slate-700 mb-2">Connect one system to begin.</p>
          <Link
            href={orgId ? `/org/${orgId}/integrations` : '#'}
            className="inline-block w-full min-h-[44px] rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 touch-manipulation text-center"
          >
            Connect
          </Link>
        </div>
      </section>
    )
  }

  return (
    <section className="pt-2" aria-label="Next step">
      <span className="text-xs text-slate-500">Next step</span>
      <div className="py-3">
        <p className="text-sm text-slate-700">Everything handled.</p>
        <p className="hidden md:block mt-2">
          <Link href="/app/routines" className="text-xs text-slate-500 underline hover:text-slate-700">
            Run a routine?
          </Link>
        </p>
      </div>
    </section>
  )
}
