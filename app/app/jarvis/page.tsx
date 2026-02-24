/**
 * V13.9 — Jarvis timeline. Single-thread: CommandBar + Timeline (Next step + Updates).
 * Subtle labels only. Max 6 blocks on mobile. More minimized (bottom link mobile; ••• desktop in bar).
 */

import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getOperatorStatusForOrg } from '@/lib/operator/operator-status-server'
import { listPendingApprovals } from '@/lib/operator/approvals'
import { getGoalsStatusForOrg } from '@/lib/goals/goal-status'
import { getContext } from '@/lib/runtime/context-memory'
import { JarvisCommandBar } from '@/components/jarvis/JarvisCommandBar'
import { JarvisStreamClient } from '@/components/jarvis/JarvisStreamClient'
import { StatusLine, type StatusLineState } from '@/components/jarvis/StatusLine'
import { DecisionCard } from '@/components/jarvis/DecisionCard'
import { JarvisUpdatesBlock } from '@/components/jarvis/JarvisUpdatesBlock'
import { SuggestionButtons } from '@/components/jarvis/SuggestionButtons'
import { V13_1AutoResume } from '@/components/operator/v13_1-auto-resume'
import { V13_1ConnectCompleted } from '@/components/operator/v13_1-connect-completed'

export const dynamic = 'force-dynamic'

function getStatusLineState(
  pendingCount: number,
  hasConnectors: boolean,
  goalsCount: number,
  statuses: { state: string }[]
): StatusLineState {
  if (pendingCount > 0) return 'attention'
  const hasBroken = statuses.some((s) => s.state === 'repairing' || s.state === 'awaiting_reauth')
  if (hasBroken) return 'attention'
  const hasBlocked = statuses.some((s) => s.state === 'awaiting_approval')
  if (hasBlocked) return 'attention'
  if (!hasConnectors && goalsCount === 0) return 'connect'
  return 'handled'
}

export default async function JarvisPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: member } = await supabase
    .from('organization_members')
    .select('organization_id')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()

  const orgId = (member as { organization_id?: string } | null)?.organization_id
  if (!orgId) redirect('/auth/login')

  const service = createServiceClient()
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000')

  const [statuses, goalsStatus, pendingApprovals, weeklySummary, recentFeed, hasConnectorsRow, completedCount] =
    await Promise.all([
      getOperatorStatusForOrg(orgId),
      getGoalsStatusForOrg(service, orgId),
      listPendingApprovals(service, orgId, 5),
      fetch(`${baseUrl}/api/org/${orgId}/weekly-summary`, { next: { revalidate: 3600 } })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      service
        .from('execution_feed_events')
        .select('human_summary, created_at')
        .eq('organization_id', orgId)
        .order('created_at', { ascending: false })
        .limit(3)
        .then((r) => ((r as { data?: { human_summary: string; created_at: string }[] }).data ?? [])),
      service.from('org_connections').select('id').eq('organization_id', orgId).eq('status', 'active').limit(1).maybeSingle(),
      service.from('command_requests').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).eq('status', 'completed').then((r) => r.count ?? 0),
    ])

  const hasConnectors = !!hasConnectorsRow?.data
  const hasZeroSuccessfulExecutions = (completedCount ?? 0) === 0
  const statusLineState = getStatusLineState(pendingApprovals.length, hasConnectors, goalsStatus.length, statuses)
  const context = getContext(orgId)
  const lastBlockedReason = context.lastBlocked?.reason ?? null

  const firstApproval = pendingApprovals[0] ?? null
  const firstGoalNeedingAttention = goalsStatus.find(
    (g) => g.state === 'awaiting_approval' || g.state === 'repairing'
  ) ?? null
  const connectPrompt = !hasConnectors && goalsStatus.length === 0

  const weekly = weeklySummary as {
    tasks_completed?: number
    drifts_prevented?: number
    authority_upgrades?: number
  } | null

  return (
    <main className="min-h-screen bg-white pb-8">
      <div className="mx-auto max-w-lg px-4 pt-2">
        <h1 className="sr-only">Jarvis</h1>

        {/* 1) Command bar (sticky) — includes More on desktop */}
        <JarvisCommandBar orgId={orgId} hasZeroSuccessfulExecutions={hasZeroSuccessfulExecutions} />
        <V13_1AutoResume />
        <V13_1ConnectCompleted />

        {/* 2) Suggestions only when zero successful executions */}
        {hasZeroSuccessfulExecutions && (
          <div className="mb-3">
            <SuggestionButtons organizationId={orgId} />
          </div>
        )}

        {/* Stream timeline (SSE + context memory); no internal ids */}
        <div className="mb-3 min-h-[44px]">
          <JarvisStreamClient orgId={orgId} lastBlockedReason={lastBlockedReason} maxBlocks={6} />
        </div>

        {/* Timeline container: status + next step + updates */}
        <div className="space-y-0 border-t border-slate-100 pt-3">
          {/* Subtle status line (no big header) */}
          <StatusLine state={statusLineState} />

          {/* 4) Next step — one block */}
          <DecisionCard
            firstApproval={firstApproval}
            firstGoal={firstGoalNeedingAttention}
            connectPrompt={connectPrompt}
            orgId={orgId}
            connectCtaUrl={connectPrompt ? `/org/${orgId}/integrations` : undefined}
          />

          {/* 5+6) Updates: single collapsible (feed + weekly) */}
          <JarvisUpdatesBlock
            feedItems={recentFeed}
            tasksCompleted={weekly?.tasks_completed ?? 0}
            driftsPrevented={weekly?.drifts_prevented ?? 0}
            authorityUpgrades={weekly?.authority_upgrades ?? 0}
          />
        </div>

        {/* More: mobile only — single link at bottom; expand to show links */}
        <nav className="md:hidden mt-6 pt-4 border-t border-slate-100" aria-label="More">
          <details className="group">
            <summary className="text-xs text-slate-500 cursor-pointer list-none min-h-[44px] flex items-center touch-manipulation">
              More
            </summary>
            <ul className="pt-2 space-y-1 text-sm text-slate-600" role="list">
              <li><Link href="/app/routines" className="underline hover:text-slate-900">Routines</Link></li>
              <li><Link href="/public/packs" className="underline hover:text-slate-900">Packs</Link></li>
              <li><Link href="/public/templates" className="underline hover:text-slate-900">Templates</Link></li>
              <li><Link href="/app/approvals" className="underline hover:text-slate-900">Action required</Link></li>
              <li><Link href="/app/assist" className="underline hover:text-slate-900">Assist</Link></li>
              <li><Link href="/app/operator" className="underline hover:text-slate-900">Advanced</Link></li>
            </ul>
          </details>
        </nav>
      </div>
    </main>
  )
}
