/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Status
 * 
 * Returns connection status for organization.
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireOrgMembership, errorResponse } from '@/lib/execution-connectors/auth-helpers'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const organizationId = searchParams.get('org')

    if (!organizationId) {
      return errorResponse('Organization ID required (query param: org)', 400)
    }

    const { userId } = await requireOrgMembership(organizationId)
    const supabase = await createClient()

    const { data: connections } = await supabase
      .from('org_connections')
      .select('id, system_name, auth_type, status, scopes_json, metadata, created_at, updated_at, last_used_at, last_test_at, last_error_code')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })

    const connectionIds = (connections || []).map((c: { id: string }) => c.id)
    const { data: events } = connectionIds.length > 0
      ? await supabase
          .from('connector_events')
          .select('id, connection_id, event_type, detail_json, created_at')
          .in('connection_id', connectionIds)
          .order('created_at', { ascending: false })
          .limit(50)
      : { data: [] }

    const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
    const { data: queueRows } = connectionIds.length > 0
      ? await supabase
          .from('connector_execution_queue')
          .select('connection_id, status, last_error_code')
          .in('connection_id', connectionIds)
          .in('status', ['queued', 'running', 'failed'])
          .gte('created_at', since7d)
      : { data: [] }

    const pendingByConn: Record<string, { count: number; lastErrorCode: string | null }> = {}
    for (const q of queueRows || []) {
      const cid = (q as { connection_id: string; status: string; last_error_code: string | null }).connection_id
      if (!pendingByConn[cid]) pendingByConn[cid] = { count: 0, lastErrorCode: null }
      pendingByConn[cid].count += 1
      const err = (q as { last_error_code: string | null }).last_error_code
      if (err) pendingByConn[cid].lastErrorCode = err
    }

    const { data: defaultPubRows } = await supabase
      .from('proof_publications')
      .select('id')
      .eq('organization_id', organizationId)
      .in('status', ['queued', 'sent'])
      .eq('template_key', 'default_publication')
      .gte('created_at', since7d)

    const defaultPubCount = (defaultPubRows || []).length

    type Conn = { id: string; system_name: string; auth_type: string; status: string; scopes_json: string[]; metadata?: { expires_at?: string }; created_at: string; updated_at: string; last_used_at?: string; last_test_at?: string; last_error_code?: string }
    type Evt = { connection_id: string; event_type: string; detail_json?: Record<string, unknown>; created_at: string }

    const formattedConnections = (connections || []).map((conn: Conn) => {
      const connectionEvents = (events || []).filter(
        (e: Evt) => e.connection_id === conn.id
      )
      const lastEvent = connectionEvents[0]
      const needsReauth =
        conn.status === 'needs_reauth' ||
        (conn.metadata?.expires_at && new Date(conn.metadata.expires_at) < new Date())
      const lastErr = (conn.last_error_code || '').toLowerCase()
      const errorIndicatesReauth =
        lastErr.includes('401') ||
        lastErr.includes('invalid_grant') ||
        lastErr.includes('token_expired') ||
        lastErr.includes('unauthorized')

      let actionableStatus: 'ok' | 'needs_reauth' | 'revoked' | 'error' = 'ok'
      if (conn.status === 'revoked') actionableStatus = 'revoked'
      else if (conn.status === 'needs_reauth' || needsReauth || errorIndicatesReauth) actionableStatus = 'needs_reauth'
      else if (conn.status === 'error' || conn.last_error_code) actionableStatus = 'error'

      const pending = pendingByConn[conn.id]

      return {
        id: conn.id,
        provider: conn.system_name,
        authType: conn.auth_type,
        status: conn.status,
        actionableStatus,
        scopes: conn.scopes_json || [],
        lastUsedAt: conn.last_used_at ?? null,
        lastTestAt: conn.last_test_at ?? null,
        lastErrorCode: conn.last_error_code ?? null,
        lastEventAt: lastEvent?.created_at ?? null,
        lastEventSnippet: lastEvent ? { event_type: lastEvent.event_type, created_at: lastEvent.created_at } : null,
        pendingFinishCount: pending?.count ?? 0,
        pendingFinishLastErrorCode: pending?.lastErrorCode ?? null,
        events: connectionEvents.slice(0, 10).map((e: Evt) => ({ event_type: e.event_type, detail_json: e.detail_json, created_at: e.created_at })),
      }
    })

    return NextResponse.json({
      connections: formattedConnections,
      recentEvents: (events || []).slice(0, 20).map((e: Evt) => ({ connection_id: e.connection_id, event_type: e.event_type, created_at: e.created_at })),
      pendingDefaultPublications: defaultPubCount,
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to get status'
    if (msg === 'Unauthorized' || String(msg).includes('authorized')) {
      return errorResponse(msg, 401)
    }
    console.error('[Connectors] Status failed:', err)
    return errorResponse(msg, 500)
  }
}
