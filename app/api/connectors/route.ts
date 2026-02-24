export const dynamic = 'force-dynamic'
/**
 * PHASE 5: Connectors API
 * 
 * List all available connectors with connection status
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { connectorRegistry } from '@/lib/connectors/registry'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  try {
    const connectors = connectorRegistry.getAll()
    const supabase = await createClient()

    // Get connection status for each connector
    const connectorsWithStatus = await Promise.all(
      connectors.map(async (connector) => {
        const health = await connector.healthCheck(userId)
        
        // Get connector metadata
        const { data: connectorData } = await supabase
          .from('connector_connections')
          .select('*')
          .eq('user_id', userId)
          .eq('connector_id', connector.id)
          .single()

        return {
          id: connector.id,
          name: connector.name || connector.id,
          description: connector.description || `Connect to ${connector.id}`,
          type: connector.type || 'oauth',
          scopes: connector.listCapabilities().map(c => c.name),
          connected: health.healthy,
          connectUrl: `/api/auth/${connector.id}/connect`,
        }
      })
    )

    return NextResponse.json(connectorsWithStatus)
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to fetch connectors' },
      { status: 500 }
    )
  }
}
