/**
 * PHASE 6: Manage API Keys
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { requireOrganizationPermission } from '@/lib/organizations/permissions'
import { createAPIKey, revokeAPIKey } from '@/lib/integrations/api-auth'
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
  const { name } = body

  if (!name || typeof name !== 'string') {
    return NextResponse.json({ error: 'Name required' }, { status: 400 })
  }

  try {
    const { key, apiKey } = await createAPIKey(organizationId, name)
    
    return NextResponse.json({
      key, // Return plaintext key only once
      apiKey: {
        id: apiKey.id,
        name: apiKey.name,
        createdAt: apiKey.createdAt,
        rateLimitPerMinute: apiKey.rateLimitPerMinute,
        rateLimitPerHour: apiKey.rateLimitPerHour,
      },
    })
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to create API key' },
      { status: 500 }
    )
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const organizationId = params.id
  const { searchParams } = new URL(request.url)
  const apiKeyId = searchParams.get('apiKeyId')

  if (!apiKeyId) {
    return NextResponse.json({ error: 'apiKeyId required' }, { status: 400 })
  }

  // Check permission
  try {
    await requireOrganizationPermission(userId, organizationId, 'canManageBilling')
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Permission denied' },
      { status: 403 }
    )
  }

  // Verify API key belongs to organization
  const supabase = await createClient()
  const { data: apiKey } = await supabase
    .from('api_keys')
    .select('organization_id')
    .eq('id', apiKeyId)
    .single()

  if (!apiKey || apiKey.organization_id !== organizationId) {
    return NextResponse.json({ error: 'API key not found' }, { status: 404 })
  }

  try {
    await revokeAPIKey(apiKeyId)
    return NextResponse.json({ success: true })
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to revoke API key' },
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

  const supabase = await createClient()
  
  const { data: apiKeys } = await supabase
    .from('api_keys')
    .select('id, name, created_at, revoked_at, last_used_at, rate_limit_per_minute, rate_limit_per_hour')
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false })

  return NextResponse.json({
    apiKeys: (apiKeys || []).map(k => ({
      id: k.id,
      name: k.name,
      createdAt: k.created_at,
      revokedAt: k.revoked_at || undefined,
      lastUsedAt: k.last_used_at || undefined,
      rateLimitPerMinute: k.rate_limit_per_minute,
      rateLimitPerHour: k.rate_limit_per_hour,
    })),
  })
}
