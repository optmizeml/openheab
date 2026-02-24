/**
 * Create organization invite
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { requireOrganizationPermission } from '@/lib/organizations/permissions'
import { createOrganizationInvite } from '@/lib/organizations/invites'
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
    await requireOrganizationPermission(userId, organizationId, 'canManageMembers')
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Permission denied' },
      { status: 403 }
    )
  }

  const body = await request.json()
  const { email, role = 'viewer' } = body

  if (!email || typeof email !== 'string') {
    return NextResponse.json({ error: 'Email required' }, { status: 400 })
  }

  if (!['owner', 'admin', 'operator', 'viewer'].includes(role)) {
    return NextResponse.json({ error: 'Invalid role' }, { status: 400 })
  }

  try {
    const invite = await createOrganizationInvite(
      organizationId,
      email,
      role as 'owner' | 'admin' | 'operator' | 'viewer',
      userId
    )

    // TODO: Send invite email with link /org/invite/{token}

    return NextResponse.json({ invite })
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to create invite' },
      { status: 500 }
    )
  }
}
