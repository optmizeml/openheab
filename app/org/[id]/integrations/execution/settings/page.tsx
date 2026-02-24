/**
 * MASS LAUNCH — Execution settings (INTERNAL_UI).
 * Autopilot toggle + scopes UI for connectors and devices.
 */

import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import Link from 'next/link'
import { ExecutionSettingsClient } from './client'

export const dynamic = 'force-dynamic'

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function ExecutionSettingsPage({ params }: PageProps) {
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

  const { mode: guardianMode } = await getSystemProtocolMode()

  const { enabled, maxActionsPerHour, currentWindowCount } = await import('@/lib/autopilot/policy').then((m) =>
    m.getAutopilotPolicyAndActivity(supabase, organizationId)
  )
  const { data: policy } = await supabase
    .from('autopilot_policies')
    .select('quiet_hours, updated_at')
    .eq('org_id', organizationId)
    .maybeSingle()
  const quietHours = (policy as { quiet_hours?: { enabled?: boolean; start?: string; end?: string } | null } | null)?.quiet_hours ?? null

  const { data: lastRun } = await supabase
    .from('autopilot_activity')
    .select('window_start, actions_count')
    .eq('org_id', organizationId)
    .order('window_start', { ascending: false })
    .limit(1)
    .maybeSingle()

  const { data: connections } = await supabase
    .from('org_connections')
    .select('id, system_name, status, last_error_code, last_block_reason')
    .eq('organization_id', organizationId)
  const connectionIds = (connections || []).map((c: { id: string }) => c.id)

  const { data: scopeConnRows } = connectionIds.length > 0
    ? await supabase
        .from('execution_scopes_connections')
        .select('connection_id, scopes_json')
        .in('connection_id', connectionIds)
    : { data: [] }
  const scopeConnMap = new Map(
    (scopeConnRows || []).map((r: { connection_id: string; scopes_json: Record<string, unknown> }) => [
      r.connection_id,
      r.scopes_json,
    ])
  )

  const { data: queueCounts } = connectionIds.length > 0
    ? await supabase
        .from('connector_execution_queue')
        .select('connection_id, status')
        .in('connection_id', connectionIds)
        .in('status', ['queued', 'running'])
    : { data: [] }
  const pendingByConn = new Map<string, number>()
  for (const r of queueCounts || []) {
    const cid = (r as { connection_id: string }).connection_id
    pendingByConn.set(cid, (pendingByConn.get(cid) || 0) + 1)
  }

  const SAFE_ACTION_KEYS = [
    'comment',
    'note',
    'message',
    'attach_reference',
    'repair_drift',
    'add_reaction',
    'reply_in_thread',
    'assign_issue',
    'set_priority',
    'set_tags',
    'set_assignee',
    'addLabelToMessage',
    'addMetadata',
  ] as const

  const DESTRUCTIVE_ACTION_KEYS = [
    'close_ticket',
    'set_case_status',
    'suspend_user',
    'add_user_to_group',
    'mark_uncollectible',
  ] as const

  const connectors = (connections || []).map((c: { id: string; system_name: string; status: string }) => {
    const scopesJson = scopeConnMap.get(c.id) as { allowed_action_keys?: string[] } | undefined
    const allowed = scopesJson?.allowed_action_keys ?? []
    return {
      connectionId: c.id,
      provider: c.system_name,
      status: c.status,
      actionableStatus: c.status === 'active' ? 'active' : 'inactive',
      lastTestAt: null,
      pendingFinishCount: pendingByConn.get(c.id) || 0,
      scopes: {
        safe: SAFE_ACTION_KEYS.filter((k) => allowed.includes(k)),
        destructive: DESTRUCTIVE_ACTION_KEYS.filter((k) => allowed.includes(k)),
      },
    }
  })

  const { data: devices } = await supabase
    .from('sidecar_device_registrations')
    .select('device_id, device_label, last_seen_at, revoked_at, is_runtime')
    .eq('organization_id', organizationId)

  const deviceIds = (devices || []).map((d: { device_id: string }) => d.device_id)
  const { data: scopeDevRows } = deviceIds.length > 0
    ? await supabase
        .from('execution_scopes_devices')
        .select('device_id, scopes_json')
        .eq('organization_id', organizationId)
        .in('device_id', deviceIds)
    : { data: [] }
  const scopeDevMap = new Map(
    (scopeDevRows || []).map((r: { device_id: string; scopes_json: Record<string, unknown> }) => [
      r.device_id,
      r.scopes_json,
    ])
  )

  const deviceList = (devices || []).map((d: {
    device_id: string
    device_label: string | null
    last_seen_at: string | null
    revoked_at: string | null
    is_runtime: boolean
  }) => {
    const scopesJson = scopeDevMap.get(d.device_id) as { allowed_planes?: string[] } | undefined
    const allowedPlanes = scopesJson?.allowed_planes ?? []
    return {
      deviceId: d.device_id,
      label: d.device_label ?? 'Unnamed device',
      lastSeenAt: d.last_seen_at ?? null,
      revokedAt: d.revoked_at ?? null,
      scopes: {
        allowedPlanes: allowedPlanes.length > 0 ? allowedPlanes : (d.is_runtime ? ['runtime_node'] : ['sidecar']),
      },
    }
  })

  // Get reference settings
  const { data: refSettings } = await supabase
    .from('org_reference_settings')
    .select('*')
    .eq('organization_id', organizationId)
    .maybeSingle()

  const data = {
    guardianMode,
    autopilot: {
      enabled,
      max_actions_per_hour: maxActionsPerHour,
      quiet_hours: quietHours,
      last_run_at: lastRun?.window_start ?? null,
      last_actions_count: lastRun?.actions_count ?? null,
      last_error_code: null,
    },
    connectors,
    devices: deviceList,
    reference: {
      attach_references: refSettings?.attach_references ?? true,
      allow_compact: refSettings?.allow_compact ?? true,
      allow_full: refSettings?.allow_full ?? false,
      allow_pre_final: refSettings?.allow_pre_final ?? false,
    },
  }

  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold text-slate-900">Execution settings</h1>
          <Link
            href={`/org/${organizationId}/integrations/execution`}
            className="text-sm text-slate-600 underline"
          >
            Back to dashboard
          </Link>
        </div>

        {(guardianMode === 'halted' || guardianMode === 'unsafe') && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Guardian mode: {guardianMode}. Execution is blocked. Autopilot cannot execute until mode is normal.
          </div>
        )}
        {guardianMode === 'degraded' && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
            Guardian degraded. Only non-destructive actions are allowed.
          </div>
        )}

        <ExecutionSettingsClient organizationId={organizationId} initialData={data} guardianMode={guardianMode} />
      </div>
    </div>
  )
}
