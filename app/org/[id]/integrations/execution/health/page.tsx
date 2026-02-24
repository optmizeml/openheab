/**
 * PHASE 4 — Execution Health Page
 * Calm, minimal, clear. No clutter. No charts. Just clarity.
 */

import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import { getAutopilotPolicyAndActivity } from '@/lib/autopilot/policy'
import { getExecutionStatus } from '@/lib/execution/org-status'
import { checkExecutionStatus } from '@/lib/execution/kill-switch'
import { createServiceClient } from '@/lib/supabase/service'
import { computeExecutionQualityScore } from '@/lib/execution/quality-score'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

interface PageProps {
  params: Promise<{ id: string }>
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>
}

export default async function ExecutionHealthPage({ params, searchParams }: PageProps) {
  const { id: organizationId } = await params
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

  const serviceSupabase = createServiceClient()
  const [{ mode: guardianMode }, autopilot, status, killSwitchStatus, qualityScore] = await Promise.all([
    getSystemProtocolMode(),
    getAutopilotPolicyAndActivity(supabase, organizationId),
    getExecutionStatus(supabase, organizationId),
    checkExecutionStatus(serviceSupabase, organizationId),
    computeExecutionQualityScore(organizationId).catch(() => ({ score: 0, label: 'Volatile' as const, successRate7d: 0, budgetBlockRate: 0, conflictRate: 0, retryRate: 0 })),
  ])

  // Get connectors
  const { data: connections } = await supabase
    .from('org_connections')
    .select('id, system_name, status, metadata')
    .eq('organization_id', organizationId)
    .order('system_name')

  // Get devices with health metrics (fallback to direct query)
  const { data: devices } = await supabase
    .from('sidecar_device_registrations')
    .select('device_id, device_label, device_type, last_seen_at, revoked_at, is_runtime')
    .eq('organization_id', organizationId)
    .order('last_seen_at', { ascending: false })
  
  const { data: pendingPlans } = await supabase
    .from('sidecar_plan_requests')
    .select('device_id')
    .eq('organization_id', organizationId)
    .eq('status', 'pending')
  
  const pendingByDevice = new Map<string, number>()
  pendingPlans?.forEach((p) => {
    const count = pendingByDevice.get(p.device_id) || 0
    pendingByDevice.set(p.device_id, count + 1)
  })
  
  const now = new Date()
  const devicesWithHealth = (devices || []).map((d: any) => {
    const isRuntime = Boolean(d.is_runtime)
    const lastSeen = d.last_seen_at ? new Date(d.last_seen_at) : null
    const heartbeatAgeMinutes = lastSeen ? Math.round((now.getTime() - lastSeen.getTime()) / (60 * 1000)) : null
    const isStale = isRuntime && heartbeatAgeMinutes !== null && heartbeatAgeMinutes > 5

    return {
      device_id: d.device_id.slice(0, 8) + '…',
      device_label: d.device_label,
      device_type: d.device_type,
      is_runtime: isRuntime,
      last_seen_at: d.last_seen_at,
      heartbeat_age_minutes: heartbeatAgeMinutes,
      is_stale: isStale,
      revoked_at: d.revoked_at,
      pending_plans: pendingByDevice.get(d.device_id) || 0,
      scopes_summary: null,
    }
  })

  // Get pending finishes
  const { data: pendingFinishes } = await supabase
    .from('connector_execution_queue')
    .select('id, connection_id, action_key, status, created_at')
    .eq('organization_id', organizationId)
    .in('status', ['queued', 'running'])
    .limit(20)

  // Get manual login required count
  const { data: manualLoginRequired } = await supabase
    .from('sidecar_plan_requests')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .eq('manual_login_required', true)

  // Get recent execution runs
  const { data: recentRuns } = await supabase
    .from('execution_runs')
    .select('id, status, created_at, completed_at')
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false })
    .limit(20)

  // Get recent feed events
  const { data: recentFeed } = await supabase
    .from('execution_feed_events')
    .select('id, human_summary, status, created_at, undo_token')
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false })
    .limit(20)

  const blocked = guardianMode === 'unsafe' || guardianMode === 'halted'
  const degraded = guardianMode === 'degraded'

  return (
    <div className="min-h-screen bg-white p-6">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-medium text-slate-900">Execution health</h1>
          <Link
            href={`/org/${organizationId}/integrations/execution/settings`}
            className="text-sm text-slate-600 underline"
          >
            Settings
          </Link>
        </div>

        {/* Guardian Mode */}
        <section className="border-b border-slate-200 pb-6">
          <h2 className="text-sm font-medium text-slate-700 mb-3">Guardian mode</h2>
          <div className="text-base text-slate-900">{guardianMode}</div>
          {!killSwitchStatus.allowed && (
            <div className="mt-2 text-sm text-red-700">Execution paused by system safety ({killSwitchStatus.reasonCode || 'EXECUTION_DISABLED'}).</div>
          )}
          {blocked && killSwitchStatus.allowed && (
            <div className="mt-2 text-sm text-red-700">Execution is blocked.</div>
          )}
          {degraded && !blocked && killSwitchStatus.allowed && (
            <div className="mt-2 text-sm text-amber-700">Only non-destructive actions allowed.</div>
          )}
        </section>

        {/* Connector Health */}
        <section className="border-b border-slate-200 pb-6">
          <h2 className="text-sm font-medium text-slate-700 mb-3">Connector health</h2>
          <div className="space-y-2">
            {connections && connections.length > 0 ? (
              connections.map((conn: any) => (
                <div key={conn.id} className="flex items-center justify-between py-2">
                  <div className="text-sm text-slate-900">{conn.system_name}</div>
                  <div className="text-sm text-slate-600">{conn.status}</div>
                </div>
              ))
            ) : (
              <div className="text-sm text-slate-600">No connectors configured</div>
            )}
          </div>
        </section>

        {/* Devices */}
        <section className="border-b border-slate-200 pb-6">
          <h2 className="text-sm font-medium text-slate-700 mb-3">Devices</h2>
          <div className="space-y-2">
            {devicesWithHealth && devicesWithHealth.length > 0 ? (
              devicesWithHealth.map((dev: any) => (
                <div key={dev.device_id} className="flex items-center justify-between py-2">
                  <div className="text-sm text-slate-900">
                    {dev.device_label || 'Unnamed device'} ({dev.device_type || 'unknown'})
                    {dev.is_runtime && <span className="ml-2 text-xs text-slate-500">(Runtime)</span>}
                    {dev.pending_plans > 0 && <span className="ml-2 text-xs text-amber-600">({dev.pending_plans} pending)</span>}
                  </div>
                  <div className="text-sm text-slate-600">
                    {dev.last_seen_at ? (
                      <>
                        {dev.is_runtime ? (
                          <>
                            {dev.heartbeat_age_minutes !== null ? `${dev.heartbeat_age_minutes}m ago` : 'Never'}
                            {dev.is_stale && <span className="ml-2 text-xs text-red-600">(Stale)</span>}
                          </>
                        ) : (
                          new Date(dev.last_seen_at).toLocaleDateString()
                        )}
                      </>
                    ) : (
                      'Never'
                    )}
                    {dev.revoked_at && <span className="ml-2 text-xs text-red-600">(Revoked)</span>}
                  </div>
                </div>
              ))
            ) : (
              <div className="text-sm text-slate-600">No devices registered</div>
            )}
          </div>
        </section>

        {/* Autopilot Status */}
        <section className="border-b border-slate-200 pb-6">
          <h2 className="text-sm font-medium text-slate-700 mb-3">Autopilot status</h2>
          <div className="space-y-1 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-600">Enabled:</span>
              <span className="text-slate-900">{autopilot.enabled ? 'Yes' : 'No'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Actions remaining:</span>
              <span className="text-slate-900">
                {Math.max(0, autopilot.maxActionsPerHour - autopilot.currentWindowCount)} / {autopilot.maxActionsPerHour}
              </span>
            </div>
          </div>
        </section>

        {/* Execution Quality */}
        <section className="border-b border-slate-200 pb-6">
          <h2 className="text-sm font-medium text-slate-700 mb-3">Execution reliability</h2>
          <div className="text-base text-slate-900">{qualityScore.label}</div>
        </section>

        {/* Execution Metrics */}
        <section className="border-b border-slate-200 pb-6">
          <h2 className="text-sm font-medium text-slate-700 mb-3">Execution metrics</h2>
          <div className="space-y-1 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-600">Total runs:</span>
              <span className="text-slate-900">{recentRuns?.length || 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Pending:</span>
              <span className="text-slate-900">{pendingFinishes?.length || 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Manual login required:</span>
              <span className="text-slate-900">{Array.isArray(manualLoginRequired) ? manualLoginRequired.length : (manualLoginRequired ?? 0)}</span>
            </div>
            <div className="mt-3 pt-3 border-t border-slate-200">
              <Link
                href={`/org/${organizationId}/integrations/execution/simulate`}
                className="text-sm text-slate-600 underline"
              >
                Simulate execution plan
              </Link>
            </div>
          </div>
        </section>

        {/* Recent Runs */}
        <section className="border-b border-slate-200 pb-6">
          <h2 className="text-sm font-medium text-slate-700 mb-3">Recent runs</h2>
          <div className="space-y-2">
            {recentRuns && recentRuns.length > 0 ? (
              recentRuns.slice(0, 10).map((run: any) => (
                <div key={run.id} className="flex items-center justify-between py-1 text-sm">
                  <span className="text-slate-900 font-mono">{run.id.slice(0, 8)}</span>
                  <span className="text-slate-600">{run.status}</span>
                </div>
              ))
            ) : (
              <div className="text-sm text-slate-600">No recent runs</div>
            )}
          </div>
        </section>

        {/* Feed */}
        <section>
          <h2 className="text-sm font-medium text-slate-700 mb-3">Feed</h2>
          <div className="space-y-2">
            {recentFeed && recentFeed.length > 0 ? (
              recentFeed.slice(0, 10).map((event: any) => (
                <div key={event.id} className="flex items-start justify-between py-1 text-sm">
                  <span className="text-slate-900 flex-1">{event.human_summary}</span>
                  <span className="text-slate-600 ml-4">{event.status}</span>
                </div>
              ))
            ) : (
              <div className="text-sm text-slate-600">No recent feed events</div>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
