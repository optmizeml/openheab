/**
 * Create organization
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const body = await request.json()
  const { name } = body

  if (!name || typeof name !== 'string' || name.trim().length === 0) {
    return NextResponse.json({ error: 'Organization name required' }, { status: 400 })
  }

  const supabase = await createClient()

  // Create organization
  const { data: org, error: orgError } = await supabase
    .from('organizations')
    .insert({
      name: name.trim(),
      owner_user_id: userId,
    })
    .select()
    .single()

  if (orgError || !org) {
    return NextResponse.json(
      { error: 'Failed to create organization' },
      { status: 500 }
    )
  }

  // Add creator as owner member
  await supabase
    .from('organization_members')
    .insert({
      organization_id: org.id,
      user_id: userId,
      role: 'owner',
    })

  // Log activity
  const { logOrganizationActivity } = await import('@/lib/organizations/activity')
  await logOrganizationActivity(
    org.id,
    userId,
    'created_responsibility', // Using this as a generic creation action
    'organization',
    org.id,
    { action: 'organization_created' }
  )

  return NextResponse.json({ organization: org })
}
