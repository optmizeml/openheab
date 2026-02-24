/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Health Check Cron
 * 
 * Scheduled job to check connector health, refresh tokens, mark needs_reauth.
 */

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { refreshTokenIfNeeded } from '@/lib/execution-connectors/token-refresh'
import { getConnectorClient } from '@/lib/execution-connectors/registry'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export const dynamic = 'force-dynamic'

export async function GET() {
  const supabase = await createClient()
  let checked = 0
  let refreshed = 0
  let needsReauth = 0
  let errors = 0

  // Get all active connections
  const { data: connections } = await supabase
    .from('org_connections')
    .select('id, organization_id, system_name, status, metadata')
    .eq('status', 'active')
    .limit(100) // Process in batches

  if (!connections || connections.length === 0) {
    return NextResponse.json({ checked: 0, refreshed: 0, needsReauth: 0 })
  }

  for (const connection of connections) {
    try {
      checked++

      // Check token expiry and refresh if needed
      const refreshResult = await refreshTokenIfNeeded(connection.id, {
        organizationId: connection.organization_id,
        systemName: connection.system_name,
        connectionId: connection.id,
      })

      if (refreshResult.refreshed) {
        refreshed++
      }

      if (refreshResult.needsReauth) {
        needsReauth++
        continue // Skip health check if needs reauth
      }

      // Perform health check
      const client = await getConnectorClient(connection.id)
      if (client) {
        const health = await client.healthCheck()
        if (!health.healthy) {
          // Mark as error if health check fails
          await supabase
            .from('org_connections')
            .update({
              status: 'error',
              updated_at: new Date().toISOString(),
            })
            .eq('id', connection.id)
        }
      }
    } catch (error) {
      errors++
      console.error(`[Connectors Health] Failed for connection ${connection.id}:`, error)
    }
  }

  return NextResponse.json({
    checked,
    refreshed,
    needsReauth,
    errors,
  })
}
