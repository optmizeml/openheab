/**
 * EXECUTION RELIABILITY — Org execution dashboard (INTERNAL_UI)
 * Plane health, pending finishes, guaranteed finishes, manual login queue, guardian banner. No marketing.
 */

import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getExecutionStatus } from '@/lib/execution/org-status'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import { listExecutionGuarantees } from '@/lib/execution/guarantee'
import Link from 'next/link'
import { RunsTab } from './runs-tab'
import { FeedTab } from './feed-tab'

export const dynamic = 'force-dynamic'

interface PageProps {
  params: Promise<{ id: string }>
  searchParams: Promise<{ filter?: string; tab?: string }>
}

export default async function ExecutionDashboardPage({ params, searchParams }: PageProps) {
  const { id: organizationId } = await params
  const { filter: guaranteeFilter, tab } = await searchParams
  const activeTab = tab === 'runs' ? 'runs' : tab === 'feed' ? 'feed' : 'guarantees'
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    notFound()
  }

  const { data: orgMember } = await supabase
    .from('organization_members')
    .select('organization_id')
    .eq('organization_id', organizationId)
    .eq('user_id', user.id)
    .maybeSingle()

  if (!orgMember) {
    notFound()
  }

  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
  const [status, { mode: guardianMode }, guarantees] = await Promise.all([
    getExecutionStatus(supabase, organizationId),
    getSystemProtocolMode(),
    listExecutionGuarantees(supabase, organizationId, since),
  ])

  const filtered =
    guaranteeFilter === 'pending'
      ? guarantees.filter((g) => g.status === 'pending')
      : guaranteeFilter === 'blocked'
        ? guarantees.filter((g) => g.status?.startsWith('blocked_') || g.status === 'manual_login_required')
        : guaranteeFilter === 'failed'
          ? guarantees.filter((g) => g.status === 'failed')
          : guarantees

  const { planes, manualLoginQueue } = status
  const blocked = guardianMode === 'unsafe' || guardianMode === 'halted'
  const degraded = guardianMode === 'degraded'

  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <h1 className="text-2xl font-semibold text-slate-900">Execution reliability</h1>

        {blocked && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Guardian mode: {guardianMode}. Execution is blocked. No connector, sidecar, or runtime actions run until mode is normal.
          </div>
        )}
        {degraded && !blocked && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
            Guardian degraded. Only non-destructive actions (comment, note, message, attach_reference, repair_drift) are allowed.
          </div>
        )}

        <section>
          <h2 className="text-lg font-medium text-slate-800 mb-2">Plane health</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="font-medium text-slate-700">Connectors</div>
              <div className="text-sm text-slate-600 mt-1">Pending: {planes.connectors.pending} · Succeeded 7d: {planes.connectors.succeeded_7d} · Failed 7d: {planes.connectors.failed_7d} · Blocked 7d: {planes.connectors.blocked_7d}</div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="font-medium text-slate-700">Sidecar</div>
              <div className="text-sm text-slate-600 mt-1">Pending: {planes.sidecar.pendingPlans} · Manual login: {planes.sidecar.manualLoginRequiredCount} · Ok 7d: {planes.sidecar.succeeded_7d} · Fail 7d: {planes.sidecar.failed_7d}</div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="font-medium text-slate-700">Runtime node</div>
              <div className="text-sm text-slate-600 mt-1">Pending: {planes.runtime_node.pending} · Failed: {planes.runtime_node.failed} · Ok 7d: {planes.runtime_node.succeeded_7d} · Fail 7d: {planes.runtime_node.failed_7d}</div>
            </div>
          </div>
        </section>

        <section>
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-lg font-medium text-slate-800">Execution observability</h2>
            <div className="flex gap-2">
              <Link
                href={`/org/${organizationId}/integrations/execution?tab=guarantees`}
                className={`text-sm px-3 py-1 rounded border ${
                  activeTab === 'guarantees'
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                Guarantees
              </Link>
              <Link
                href={`/org/${organizationId}/integrations/execution?tab=runs`}
                className={`text-sm px-3 py-1 rounded border ${
                  activeTab === 'runs'
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                Runs
              </Link>
              <Link
                href={`/org/${organizationId}/integrations/execution?tab=feed`}
                className={`text-sm px-3 py-1 rounded border ${
                  activeTab === 'feed'
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                Feed
              </Link>
            </div>
          </div>

          {activeTab === 'guarantees' && (
            <>
              <div className="flex gap-2 mb-2">
                <Link href={`/org/${organizationId}/integrations/execution?tab=guarantees`} className="text-sm px-2 py-1 rounded border border-slate-200 bg-white text-slate-700">All</Link>
                <Link href={`/org/${organizationId}/integrations/execution?tab=guarantees&filter=pending`} className="text-sm px-2 py-1 rounded border border-slate-200 bg-white text-slate-700">Pending</Link>
                <Link href={`/org/${organizationId}/integrations/execution?tab=guarantees&filter=blocked`} className="text-sm px-2 py-1 rounded border border-slate-200 bg-white text-slate-700">Blocked</Link>
                <Link href={`/org/${organizationId}/integrations/execution?tab=guarantees&filter=failed`} className="text-sm px-2 py-1 rounded border border-slate-200 bg-white text-slate-700">Failed</Link>
              </div>
              <ul className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
                {filtered.length === 0 ? (
                  <li className="px-4 py-3 text-sm text-slate-500">None</li>
                ) : (
                  filtered.slice(0, 50).map((g, i) => (
                    <li key={i} className="px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                      <span className="font-medium text-slate-700">{g.provider ?? g.plane}</span>
                      <span className="text-sm text-slate-600">{g.actionKey ?? '—'}</span>
                      <span className="text-xs px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">{g.status}</span>
                      <span className="text-xs text-slate-500">{g.executionEventId}</span>
                      {g.lastErrorCode && <span className="text-xs text-red-600">Last error: {g.lastErrorCode.slice(0, 60)}</span>}
                      {g.nextRetryAt && <span className="text-xs text-slate-500">Retry: {g.nextRetryAt}</span>}
                      {g.guidance && <span className="text-xs text-slate-600 w-full">{g.guidance}</span>}
                      <Link href={`/verify/event/${g.executionEventId}`} className="text-xs underline text-slate-600">Verify</Link>
                    </li>
                  ))
                )}
              </ul>
            </>
          )}

          {activeTab === 'runs' && <RunsTab organizationId={organizationId} />}
          {activeTab === 'feed' && <FeedTab organizationId={organizationId} />}
        </section>

        <section>
          <h2 className="text-lg font-medium text-slate-800 mb-2">Pending finishes (by provider)</h2>
          <ul className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
            {planes.connectors.connections.length === 0 ? (
              <li className="px-4 py-3 text-sm text-slate-500">No connections</li>
            ) : (
              planes.connectors.connections.map((c) => (
                <li key={c.connectionId} className="px-4 py-3 flex justify-between items-center">
                  <span className="font-medium text-slate-700">{c.provider}</span>
                  <span className="text-sm text-slate-600">
                    Pending: {c.pendingFinishCount} · Failed 7d: {c.failed7d} · Blocked 7d: {c.blocked7d}
                    {c.lastBlockReason && ` · ${c.lastBlockReason}`}
                    {c.lastErrorCode && ` · Last error: ${c.lastErrorCode.slice(0, 50)}`}
                  </span>
                </li>
              ))
            )}
          </ul>
        </section>

        <section>
          <h2 className="text-lg font-medium text-slate-800 mb-2">Manual login required</h2>
          {manualLoginQueue.length === 0 ? (
            <p className="text-sm text-slate-500">None</p>
          ) : (
            <ul className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
              {manualLoginQueue.map((q, i) => (
                <li key={i} className="px-4 py-3">
                  <div className="text-sm text-slate-700">Device: {q.deviceId} · Subject: {q.subjectType} / {q.subjectFingerprint?.slice(0, 8)}</div>
                  {q.resumeHint?.instruction && <div className="text-sm text-slate-600 mt-1">{q.resumeHint.instruction}</div>}
                </li>
              ))}
            </ul>
          )}
        </section>

          <p className="text-sm text-slate-500">
          <Link href={`/org/${organizationId}/integrations/execution/settings`} className="underline">Settings</Link>
          {' · '}
          <Link href={`/org/${organizationId}/integrations/onboard`} className="underline">Onboard</Link>
          {' · '}
          <Link href={`/org/${organizationId}/integrations/connectors`} className="underline">Connectors</Link>
          {' · '}
          <Link href={`/org/${organizationId}/integrations`} className="underline">Integrations</Link>
        </p>
      </div>
    </div>
  )
}
