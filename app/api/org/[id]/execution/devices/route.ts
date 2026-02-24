/**
 * ORG EXECUTION DEVICES — Device health rollup (INTERNAL_UI)
 * Returns device health metrics without secrets
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireOrgMembership } from '@/lib/execution-connectors/auth-helpers'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: organizationId } = await params
    await requireOrgMembership(organizationId)
    const supabase = await createClient()

    // Get devices with health metrics
    const { data: devices, error } = await supabase
      .from('sidecar_device_registrations')
      .select('device_id, device_label, device_type, last_seen_at, paired_at, revoked_at, created_at, is_runtime')
      .eq('organization_id', organizationId)
      .order('last_seen_at', { ascending: false, nullsFirst: false })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // Get pending plans per device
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

    // Get scopes summary per device
    const { data: scopes } = await supabase
      .from('execution_scopes_devices')
      .select('device_id, scopes_json')
      .eq('organization_id', organizationId)

    const scopesByDevice = new Map<string, any>()
    scopes?.forEach((s) => {
      scopesByDevice.set(s.device_id, s.scopes_json)
    })

    // Format response (no secrets)
    const now = new Date()
    const devicesWithHealth = (devices || []).map((d: any) => {
      const isRuntime = Boolean(d.is_runtime)
      const lastSeen = d.last_seen_at ? new Date(d.last_seen_at) : null
      const heartbeatAgeMinutes = lastSeen ? Math.round((now.getTime() - lastSeen.getTime()) / (60 * 1000)) : null
      
      return {
        device_id: d.device_id.slice(0, 8) + '…', // Truncated, no full ID
        device_label: d.device_label,
        device_type: d.device_type,
        is_runtime: isRuntime,
        last_seen_at: d.last_seen_at,
        heartbeat_age_minutes: heartbeatAgeMinutes, // Runtime heartbeat age
        paired_at: d.paired_at,
        revoked_at: d.revoked_at,
        pending_plans: pendingByDevice.get(d.device_id) || 0,
        scopes_summary: scopesByDevice.get(d.device_id) || null,
      }
    })

    return NextResponse.json({
      organization_id: organizationId,
      devices: devicesWithHealth,
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Internal error'
    if (message.includes('Unauthorized') || message.includes('Not authorized')) {
      return NextResponse.json({ error: message }, { status: 401 })
    }
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
