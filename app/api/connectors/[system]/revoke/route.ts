/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Revoke Connection
 * 
 * Revokes a connector connection (locally and at provider if supported).
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireOrgMembership, errorResponse, successResponse } from '@/lib/execution-connectors/auth-helpers'
import { createClient } from '@/lib/supabase/server'
import { recordConnectorEvent } from '@/lib/execution-connectors/events'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ system: string }> }
) {
  try {
    const { system } = await params
    const body = await request.json().catch(() => ({}))
    const organizationId = body.organizationId ?? body.orgId

    if (!organizationId) {
      return errorResponse('Organization ID required (body: orgId or organizationId)', 400)
    }

    const { userId } = await requireOrgMembership(organizationId)

    const supabase = await createClient()

    // Get connection
    const { data: connection } = await supabase
      .from('org_connections')
      .select('id, system_name, auth_type')
      .eq('organization_id', organizationId)
      .eq('system_name', system)
      .single()

    if (!connection) {
      return errorResponse('Connection not found', 404)
    }

    // Revoke at provider (best-effort)
    try {
      await revokeAtProvider(system, connection.id)
    } catch (error) {
      console.warn(`[Connectors] Provider revocation failed for ${system}:`, error)
      // Continue with local revocation even if provider revocation fails
    }

    // Mark as revoked locally
    await supabase
      .from('org_connections')
      .update({
        status: 'revoked',
        updated_at: new Date().toISOString(),
      })
      .eq('id', connection.id)

    // Delete encrypted secrets
    await supabase.from('connection_secrets').delete().eq('connection_id', connection.id)

    await recordConnectorEvent(connection.id, 'revoke', {
      reason: 'user_requested',
      actor_user_id: userId,
    })

    return successResponse({ ok: true })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to revoke connection'
    if (msg === 'Unauthorized' || msg.includes('authorized')) {
      return errorResponse(msg, 401)
    }
    console.error('[Connectors] Revoke failed:', err)
    return errorResponse(msg, 500)
  }
}

/**
 * Revoke at provider (best-effort, may not be supported).
 */
async function revokeAtProvider(systemName: string, connectionId: string): Promise<void> {
  // Most providers don't support programmatic revocation
  // This is a placeholder for future implementation
  // For now, we only revoke locally
}
