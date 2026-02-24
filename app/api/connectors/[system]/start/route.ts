/**
 * ZERO-TOUCH EXECUTION CONNECTORS — OAuth Start
 * GET /api/connectors/[provider]/start?org=...
 * Auth required (org member). HMAC state, redirect to provider.
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, getOrganizationId, errorResponse } from '@/lib/execution-connectors/auth-helpers'
import { signState } from '@/lib/execution-connectors/oauth-state-hmac'
import { recordConnectorEvent } from '@/lib/execution-connectors/events'
import { generateOAuthUrl, getOAuthConfig } from '@/lib/execution-connectors/oauth'
import type { ConnectorSystemName } from '@/lib/execution-connectors/types'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

const PROVIDERS: ConnectorSystemName[] = ['jira', 'zendesk', 'slack', 'google', 'microsoft', 'stripe', 'okta', 'salesforce']

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ system: string }> }
) {
  try {
    const { userId } = await requireAuth()
    const { system } = await params
    const searchParams = request.nextUrl.searchParams
    const provider = system.toLowerCase()

    if (!PROVIDERS.includes(provider as ConnectorSystemName)) {
      return errorResponse(`Unsupported provider: ${system}`, 400)
    }

    const organizationId = await getOrganizationId(searchParams, userId)
    if (!organizationId) {
      return errorResponse('Organization ID required (query param: org)', 400)
    }

    const { requireOrgMembership } = await import('@/lib/execution-connectors/auth-helpers')
    await requireOrgMembership(organizationId)

    const config = getOAuthConfig(provider)
    if (!config) {
      return errorResponse(`OAuth config not found for provider: ${provider}`, 500)
    }

    const returnTo = searchParams.get('returnTo') || `/org/${organizationId}/integrations/connectors`
    const stateToken = signState({ orgId: organizationId, provider, returnTo })

    await recordConnectorEvent(null, 'oauth_start', {
      org_id: organizationId,
      provider,
      state_id_prefix: stateToken.slice(0, 12),
    })

    const authUrl = generateOAuthUrl(config, organizationId, stateToken)
    return NextResponse.redirect(authUrl)
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to start OAuth flow'
    if (msg === 'Unauthorized' || msg.includes('authorized')) {
      return errorResponse(msg, 401)
    }
    console.error('[Connectors] OAuth start failed:', error)
    return errorResponse(msg, 500)
  }
}
