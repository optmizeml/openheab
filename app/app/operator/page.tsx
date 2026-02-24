/**
 * ExecutionOS V4 — Operator home. Everything handled | Action required | Something broke. Mobile-first.
 */

import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getOperatorStatusForOrg } from '@/lib/operator/operator-status-server'
import { listPendingApprovals } from '@/lib/operator/approvals'
import { getGoalsStatusForOrg } from '@/lib/goals/goal-status'
import { OperatorCommandBar } from '@/components/operator/operator-command-bar'
import { OperatorLifeAreaTabs } from '@/components/operator/operator-life-area-tabs'
import { AhaOutcomeBanner } from '@/components/operator/aha-outcome-banner'
import { FirstCommandSuggestions } from '@/components/operator/v7-first-command-suggestions'
import { V10OnboardingSuggestions } from '@/components/operator/v10-onboarding-suggestions'
import { V13_1SuggestionCards } from '@/components/operator/v13_1-suggestion-cards'
import { V13_1AutoResume } from '@/components/operator/v13_1-auto-resume'
import { V13_1ConnectCompleted } from '@/components/operator/v13_1-connect-completed'
import { V13_1OnboardingViewed } from '@/components/operator/v13_1-onboarding-viewed'
import { AuthorityMagicBanner } from '@/components/operator/v7-authority-magic-banner'
import { V10AuthorityBadge } from '@/components/operator/v10-authority-badge'
import { isSoloMode } from '@/lib/org/v7-profile-type'

export const dynamic = 'force-dynamic'

function globalStatusLine(
  statuses: { state: string }[],
  pendingApprovalsCount: number,
  hasConnectors: boolean,
  goalsCount: number
): string {
  if (pendingApprovalsCount > 0) return 'Action required.'
  const hasBroken = statuses.some((s) => s.state === 'repairing' || s.state === 'awaiting_reauth')
  if (hasBroken) return 'Something broke.'
  const hasBlocked = statuses.some((s) => s.state === 'awaiting_approval')
  if (hasBlocked) return 'Action required.'
  const hasActive = statuses.some((s) => s.state === 'maintaining' || s.state === 'initializing')
  if (hasActive || goalsCount > 0) return 'Everything handled.'
  if (!hasConnectors && goalsCount === 0) return 'Connect one system to begin.'
  return 'Everything handled.'
}

export default async function OperatorHomePage() {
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
  const service = createServiceClient()
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000')
  
  // V7: Check if solo mode
  const soloMode = orgId ? await isSoloMode(supabase, orgId) : false
  
  // V7: Check if first command (no history, no goals, no connectors)
  const { data: commandHistory } = orgId ? await service.from('command_requests').select('id').eq('organization_id', orgId).limit(1) : { data: [] }
  const hasCommandHistory = (commandHistory?.length ?? 0) > 0
  
  const [statuses, goalsStatus, pendingApprovals, weeklySummary] = orgId
    ? await Promise.all([
        getOperatorStatusForOrg(orgId),
        getGoalsStatusForOrg(service, orgId),
        listPendingApprovals(service, orgId, 50),
        fetch(`${baseUrl}/api/org/${orgId}/weekly-summary`, { next: { revalidate: 3600 } }).then((r) => r.ok ? r.json() : null).catch(() => null),
      ])
    : [[], [], [], null]
  const pendingApprovalsCount = pendingApprovals.length
  const goalIds = goalsStatus.map((g) => g.goal_id)
  let boundIntentIds = new Set<string>()
  if (orgId && goalIds.length > 0) {
    const { data: bindings } = await service.from('goal_bindings').select('intent_id').in('goal_id', goalIds)
    boundIntentIds = new Set((bindings ?? []).map((b) => (b as { intent_id: string }).intent_id))
  }
  const standaloneStatuses = statuses.filter((s) => !boundIntentIds.has(s.intent_id))
  const { data: connRow } = orgId
    ? await service.from('org_connections').select('id').eq('organization_id', orgId).eq('status', 'active').limit(1).maybeSingle()
    : { data: null }
  const hasConnectors = !!connRow
  const interruptions = standaloneStatuses.filter(
    (s) =>
      s.state === 'awaiting_approval' ||
      s.state === 'awaiting_reauth' ||
      (s.state === 'repairing' && s.interruptions_count > 0)
  )
  const activeIntents = standaloneStatuses.filter((s) => s.state !== 'fulfilled' && s.state !== 'paused')
  const suggestionApprovals = pendingApprovals.filter((a) => a.approval_type === 'suggest_goal').slice(0, 3)
  const statusLine = globalStatusLine(statuses, pendingApprovalsCount, hasConnectors, goalsStatus.length)
  const recentCommands = orgId
    ? await service.from('command_requests').select('id, status, explanation, updated_at, execution_event_id').eq('organization_id', orgId).order('created_at', { ascending: false }).limit(3)
    : { data: [] }
  const recentList = (recentCommands.data ?? []) as { id: string; status: string; explanation: { what?: string } | null; updated_at: string; execution_event_id: string | null }[]

  let ahaExecutionEventId: string | null = null
  const latestCompleted = recentList[0]
  if (latestCompleted?.status === 'completed' && latestCompleted.execution_event_id) {
    try {
      const base = process.env.NEXT_PUBLIC_APP_URL ?? (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000')
      const res = await fetch(`${base.replace(/\/$/, '')}/api/public/clearing/${latestCompleted.execution_event_id}`, { headers: { Accept: 'application/json' }, next: { revalidate: 0 } })
      if (res.ok) {
        const data = (await res.json()) as { drift_status?: string; canonical?: boolean }
        if (data.drift_status !== 'diverged' && (data.canonical === true || data.drift_status === 'aligned')) {
          ahaExecutionEventId = latestCompleted.execution_event_id
        }
      }
    } catch {
      // Skip AHA if clearing check fails
    }
  }

  // V7: Check if should show first command suggestions (no history, no goals, no connectors)
  const showFirstCommandSuggestions = !hasCommandHistory && goalsStatus.length === 0 && !hasConnectors

  // V13.1: Zero successful executions and no goals → show one-click suggestion cards
  let completedCount: number | null = 1
  if (orgId) {
    try {
      const r = await service.from('command_requests').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).eq('status', 'completed')
      completedCount = r.count
    } catch {
      completedCount = 0
    }
  }
  const hasZeroSuccessfulExecutions = (completedCount ?? 0) === 0
  const showV13_1Suggestions = hasZeroSuccessfulExecutions && goalsStatus.length === 0 && orgId

  let activeRoutinesCount = 0
  if (orgId) {
    try {
      const r = await service.from('operator_routines').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).eq('active', true)
      activeRoutinesCount = r.count ?? 0
    } catch {
      activeRoutinesCount = 0
    }
  }

  return (
    <main className="min-h-screen bg-white p-4 sm:p-6 max-w-lg mx-auto">
      <h1 className="sr-only">OpenHeab</h1>
      <OperatorCommandBar />
      <V13_1AutoResume />
      <V13_1ConnectCompleted />
      <V13_1OnboardingViewed active={hasZeroSuccessfulExecutions && !!orgId} />

      {/* V13.2 Mobile: 1) Command bar 2) Suggestion cards 3) Status line 4) One goal OR first approval 5) Weekly summary. Max 6 blocks. */}
      {showV13_1Suggestions && orgId && (
        <section className="mb-4 md:mb-4" aria-label="Suggested actions">
          <V13_1SuggestionCards organizationId={orgId} />
        </section>
      )}
      {showFirstCommandSuggestions && !showV13_1Suggestions && orgId && (
        <div className="mb-4">
          <p className="text-sm font-medium text-slate-900 mb-3">Connect one system to begin.</p>
          <V10OnboardingSuggestions
            organizationId={orgId}
            onSuggestionClick={async (command) => {
              if (typeof window !== 'undefined') {
                const event = new CustomEvent('prefill-command', { detail: { command } })
                window.dispatchEvent(event)
              }
            }}
          />
        </div>
      )}

      {/* 3. Status line */}
      <p className="text-base font-medium text-slate-900 mb-4" role="status">
        {statusLine === 'Something broke.' && pendingApprovalsCount === 0 && <span className="text-red-600" aria-hidden>🔴 </span>}
        {statusLine.includes('action required') && pendingApprovalsCount > 0 && <span className="text-amber-600" aria-hidden>🟡 </span>}
        {statusLine === 'Everything handled.' && <span className="text-emerald-600" aria-hidden>🟢 </span>}
        {statusLine}
      </p>

      {/* 4. One active goal OR first pending approval (mobile: single block) */}
      <div className="mb-4 md:contents">
        {pendingApprovalsCount > 0 && (
          <section className="mb-4 md:mb-4">
            <Link
              href="/approvals"
              className="block min-h-[44px] rounded-lg border border-slate-200 p-3 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              Resolve
              <span className="ml-2 rounded-full bg-slate-200 px-2 py-0.5 text-xs">{pendingApprovalsCount}</span>
            </Link>
          </section>
        )}
        {pendingApprovalsCount === 0 && goalsStatus.length > 0 && (
          <section className="mb-4">
            <p className="text-sm font-medium text-slate-700 mb-2">Active</p>
            <div className="rounded-lg border border-slate-200 p-3 text-sm text-slate-800">
              {goalsStatus[0]?.description ?? goalsStatus[0]?.goal_type ?? 'Goal'}
            </div>
          </section>
        )}
      </div>

      {/* 5. Routines running (one block) */}
      {activeRoutinesCount > 0 && (
        <section className="mb-4">
          <Link
            href="/app/routines"
            className="block min-h-[44px] rounded-lg border border-slate-200 p-3 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            Routines running: {activeRoutinesCount}
          </Link>
        </section>
      )}

      {/* 6. Weekly summary (collapsed by default) */}
      {weeklySummary && (weeklySummary.tasks_completed > 0 || weeklySummary.drifts_prevented > 0) && (
        <details className="mb-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <summary className="min-h-[44px] cursor-pointer text-xs font-medium text-slate-700 flex items-center">Last week</summary>
          <ul className="text-xs text-slate-600 space-y-1 mt-2">
            <li>• You didn&apos;t have to touch {weeklySummary.tasks_completed} {weeklySummary.tasks_completed === 1 ? 'thing' : 'things'}.</li>
            {weeklySummary.drifts_prevented > 0 && (
              <li>• {weeklySummary.drifts_prevented} {weeklySummary.drifts_prevented === 1 ? 'issue' : 'issues'} fixed before {weeklySummary.drifts_prevented === 1 ? 'it' : 'they'} escalated.</li>
            )}
            {weeklySummary.authority_upgrades > 0 && (
              <li>• {weeklySummary.authority_upgrades} {weeklySummary.authority_upgrades === 1 ? 'task' : 'tasks'} now automatic.</li>
            )}
          </ul>
        </details>
      )}

      {/* 7. Success moment (Aha banner only; no stacked recent list on mobile) */}
      {ahaExecutionEventId && (
        <div className="mb-4">
          <AhaOutcomeBanner executionEventId={ahaExecutionEventId} />
        </div>
      )}

      {/* Desktop: authority badge, full approvals/goals, recent list, life area tabs */}
      {orgId && goalsStatus.length > 0 && (
        <div className="hidden md:block mb-4">
          <V10AuthorityBadge
            organizationId={orgId}
            actionFamily={goalsStatus[0]?.goal_type || 'unknown'}
          />
        </div>
      )}
      {goalsStatus.length > 1 && (
        <details className="hidden md:block mb-4">
          <summary className="text-sm font-medium text-slate-700 mb-2 cursor-pointer">Active goals</summary>
          <ul className="space-y-2 mt-2">
            {goalsStatus.slice(1, 5).map((g) => (
              <li key={g.goal_id}>
                <span className="block rounded border border-slate-200 p-3 text-sm text-slate-800">
                  {g.description ?? g.goal_type}
                  {g.created_via_observer && (
                    <span className="ml-2 text-xs text-slate-500">Observed automatically.</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {recentList.length > 0 && recentList.some((c) => c.status === 'completed') && !ahaExecutionEventId && (
        <section className="hidden md:block mb-4">
          {recentList.filter((c) => c.status === 'completed').slice(0, 3).map((c) => (
            <div key={c.id} className="mb-2 rounded border border-slate-200 p-3 text-sm text-slate-800">
              {c.explanation?.what ?? 'Completed'}
            </div>
          ))}
        </section>
      )}
      {statuses.length > 0 && standaloneStatuses.length > 0 && (
        <div className="hidden md:block">
          <OperatorLifeAreaTabs
            statuses={standaloneStatuses}
            interruptions={interruptions}
            activeIntents={activeIntents}
            pendingApprovalsCount={pendingApprovalsCount}
          />
        </div>
      )}
      {statuses.length === 0 && goalsStatus.length === 0 && !hasConnectors && (
        <section className="hidden md:block rounded-lg border border-slate-200 bg-slate-50 p-4">
          <p className="text-sm font-medium text-slate-900 mb-3">Connect a billing provider to begin.</p>
          <Link
            href={orgId ? `/org/${orgId}/integrations` : '#'}
            className="inline-block min-h-[44px] rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-100"
          >
            Connect
          </Link>
        </section>
      )}
      {statuses.length === 0 && hasConnectors && (
        <div className="hidden md:block">
          {pendingApprovalsCount > 0 && (
            <Link
              href="/approvals"
              className="mb-3 block min-h-[44px] rounded border border-slate-200 p-3 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              Resolve
              <span className="ml-2 rounded-full bg-slate-200 px-2 py-0.5 text-xs">{pendingApprovalsCount}</span>
            </Link>
          )}
          <p className="text-sm text-slate-500">No active processes. Use the bar above to tell the operator what to do.</p>
        </div>
      )}
    </main>
  )
}
