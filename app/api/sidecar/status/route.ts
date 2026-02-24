/**
 * SIDECAR — Status (internal, org auth)
 * Returns sidecar devices, pending plans, divergences, connector queue for org.
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireOrgMembership, errorResponse } from '@/lib/execution-connectors/auth-helpers'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS: RouteClassification = 'INTERNAL_CONTROL'
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const organizationId = searchParams.get('org')

    if (!organizationId) {
      return errorResponse('Organization ID required (query param: org)', 400)
    }

    await requireOrgMembership(organizationId)
    const supabase = await createClient()

    // Sidecar devices
    const { data: devices } = await supabase
      .from('sidecar_device_registrations')
      .select('device_id, last_seen_at, created_at')
      .eq('organization_id', organizationId)
      .order('last_seen_at', { ascending: false })
      .limit(10)

    // Pending plans
    const { data: pendingPlans } = await supabase
      .from('sidecar_plan_requests')
      .select('id, device_id, subject_type, subject_fingerprint, status, idempotency_key, updated_at')
      .eq('organization_id', organizationId)
      .in('status', ['pending', 'running'])
      .order('updated_at', { ascending: false })
      .limit(50)

    // Divergences
    const { data: divergences } = await supabase
      .from('divergence_records')
      .select('id, subject_type, subject_fingerprint, status, repair_plane, updated_at')
      .eq('organization_id', organizationId)
      .in('status', ['open', 'repair_queued'])
      .order('updated_at', { ascending: false })
      .limit(50)

    // Connector queue (for same org)
    const { data: connections } = await supabase
      .from('org_connections')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('status', 'active')

    const connectionIds = (connections || []).map((c: { id: string }) => c.id)
    const { data: connectorQueue } = connectionIds.length > 0
      ? await supabase
          .from('connector_execution_queue')
          .select('id, connection_id, action_key, status, last_error_code, updated_at')
          .in('connection_id', connectionIds)
          .in('status', ['queued', 'running', 'failed'])
          .order('updated_at', { ascending: false })
          .limit(50)
      : { data: [] }

    // Get last error codes from plan requests and divergences
    const planErrors = await supabase
      .from('sidecar_plan_requests')
      .select('last_error_code')
      .eq('organization_id', organizationId)
      .in('status', ['failed'])
      .order('updated_at', { ascending: false })
      .limit(1)

    const divErrors = await supabase
      .from('divergence_records')
      .select('last_error_code')
      .eq('organization_id', organizationId)
      .in('status', ['conflict'])
      .order('updated_at', { ascending: false })
      .limit(1)

    return NextResponse.json({
      devices: (devices || []).map((d: any) => ({
        deviceId: d.device_id,
        lastSeenAt: d.last_seen_at,
        createdAt: d.created_at,
      })),
      pendingPlans: (pendingPlans || []).map((p: any) => ({
        id: p.id,
        deviceId: p.device_id,
        subjectType: p.subject_type,
        subjectFingerprint: p.subject_fingerprint,
        status: p.status,
        idempotencyKey: p.idempotency_key ?? null,
        isRuntime: (p.idempotency_key || '').toString().startsWith('desktop|'),
        lastErrorCode: null,
        updatedAt: p.updated_at,
      })),
      divergences: (divergences || []).map((d: any) => ({
        id: d.id,
        subjectType: d.subject_type,
        subjectFingerprint: d.subject_fingerprint,
        status: d.status,
        repairPlane: d.repair_plane,
        lastErrorCode: null,
        updatedAt: d.updated_at,
      })),
      connectorQueue: (connectorQueue || []).map((q: any) => ({
        id: q.id,
        connectionId: q.connection_id,
        actionKey: q.action_key,
        status: q.status,
        lastErrorCode: q.last_error_code,
        updatedAt: q.updated_at,
      })),
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Internal error'
    if (message.includes('Unauthorized') || message.includes('Not authorized')) {
      return errorResponse(message, 401)
    }
    return errorResponse(message, 500)
  }
}
