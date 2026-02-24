/**
 * ZERO-TOUCH EXECUTION CONNECTORS — API Key Connect
 * 
 * Connects a connector using API key or webhook URL.
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireOrgMembership, errorResponse, successResponse } from '@/lib/execution-connectors/auth-helpers'
import { createClient } from '@/lib/supabase/server'
import { storeConnectorSecret } from '@/lib/execution-connectors/secrets'
import { recordConnectorEvent } from '@/lib/execution-connectors/events'
import type { ConnectorSystemName } from '@/lib/execution-connectors/types'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ system: string }> }
) {
  try {
    const { system } = await params
    const body = await request.json()
    const { organizationId, apiKey, webhookUrl, token, metadata } = body

    if (!organizationId) {
      return errorResponse('Organization ID required', 400)
    }

    await requireOrgMembership(organizationId)

    // Validate input
    const secretValue = apiKey || webhookUrl || token
    if (!secretValue) {
      return errorResponse('API key, webhook URL, or token required', 400)
    }

    // Validate format (basic checks, never log secrets)
    if (typeof secretValue !== 'string' || secretValue.length < 8) {
      return errorResponse('Invalid secret format', 400)
    }

    // Check for suspicious patterns (basic validation)
    if (secretValue.includes('password') || secretValue.includes('secret')) {
      // This is just a basic check; real validation would be more sophisticated
      console.warn('[Connectors] Suspicious secret pattern detected (not blocking)')
    }

    const supabase = await createClient()

    // Create or update connection
    const { data: connection, error: connError } = await supabase
      .from('org_connections')
      .upsert(
        {
          organization_id: organizationId,
          system_name: system as ConnectorSystemName,
          auth_type: webhookUrl ? 'webhook_only' : 'api_key',
          status: 'active',
          scopes_json: [],
          metadata: metadata || {},
          updated_at: new Date().toISOString(),
          last_used_at: new Date().toISOString(),
        },
        {
          onConflict: 'organization_id,system_name',
        }
      )
      .select('id')
      .single()

    if (connError || !connection) {
      return errorResponse(`Failed to create connection: ${connError?.message}`, 500)
    }

    const connectionId = connection.id

    // Store encrypted secret
    await storeConnectorSecret(connectionId, secretValue, {
      organizationId,
      systemName: system as ConnectorSystemName,
      connectionId,
    })

    // Record event
    await recordConnectorEvent(connectionId, 'connected', {
      systemName: system,
      authType: webhookUrl ? 'webhook_only' : 'api_key',
    })

    return successResponse({ connectionId })
  } catch (error: any) {
    if (error.message === 'Unauthorized' || error.message.includes('authorized')) {
      return errorResponse(error.message, 401)
    }
    console.error('[Connectors] API key connect failed:', error)
    return errorResponse(error.message || 'Failed to connect', 500)
  }
}
