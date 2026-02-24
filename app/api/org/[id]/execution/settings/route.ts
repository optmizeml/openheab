/**
 * MASS LAUNCH — Get execution settings for org (INTERNAL_UI).
 * Returns guardian mode, autopilot config, connectors with scopes, devices with scopes.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireOrgMembership, errorResponse } from '@/lib/execution-connectors/auth-helpers'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import { getAutopilotPolicyAndActivity } from '@/lib/autopilot/policy'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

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

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: organizationId } = await params
    await requireOrgMembership(organizationId)
    const supabase = await createClient()
    const { mode: guardianMode } = await getSystemProtocolMode()

    const { enabled, maxActionsPerHour, currentWindowCount } = await getAutopilotPolicyAndActivity(supabase, organizationId)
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

    return NextResponse.json({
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
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Error'
    if (message.includes('Unauthorized') || message.includes('Not authorized')) {
      return errorResponse(message, 401)
    }
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
