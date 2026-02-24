/**
 * PHASE 6: Manage Webhook Endpoints
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { requireOrganizationPermission } from '@/lib/organizations/permissions'
import { createWebhookEndpoint, getWebhookEndpoints } from '@/lib/integrations/webhooks'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const organizationId = params.id

  // Check permission
  try {
    await requireOrganizationPermission(userId, organizationId, 'canManageBilling')
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Permission denied' },
      { status: 403 }
    )
  }

  const body = await request.json()
  const { url, eventTypes } = body

  if (!url || typeof url !== 'string') {
    return NextResponse.json({ error: 'URL required' }, { status: 400 })
  }

  if (!Array.isArray(eventTypes) || eventTypes.length === 0) {
    return NextResponse.json({ error: 'eventTypes array required' }, { status: 400 })
  }

  try {
    const { endpoint, secret } = await createWebhookEndpoint(
      organizationId,
      url,
      eventTypes
    )
    
    return NextResponse.json({
      endpoint: {
        id: endpoint.id,
        url: endpoint.url,
        eventTypes: endpoint.eventTypes,
        active: endpoint.active,
        createdAt: endpoint.createdAt,
      },
      secret, // Return plaintext secret only once
    })
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to create webhook endpoint' },
      { status: 500 }
    )
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const organizationId = params.id

  // Check permission
  try {
    await requireOrganizationPermission(userId, organizationId, 'canManageBilling')
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Permission denied' },
      { status: 403 }
    )
  }

  try {
    const endpoints = await getWebhookEndpoints(organizationId)
    
    // Mask secrets in response
    return NextResponse.json({
      endpoints: endpoints.map(e => ({
        id: e.id,
        url: e.url,
        eventTypes: e.eventTypes,
        active: e.active,
        createdAt: e.createdAt,
        // Don't return secret
      })),
    })
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to get webhook endpoints' },
      { status: 500 }
    )
  }
}
