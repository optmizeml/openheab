/**
 * RELIANCE LAYER - Assertion Policies API
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, isAuthSuccess } from '@/lib/api-utils/auth'
import { createClient } from '@/lib/supabase/server'
import { createAssertionPolicy, getActivePolicies, checkPolicyRequirement } from '@/lib/reliance/assertion-policy'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await requireAuth(request); if (!isAuthSuccess(auth)) return auth; const { userId } = auth
    const organizationId = params.id

    const supabase = await createClient()

    // Verify access
    const { data: member } = await supabase
      .from('organization_members')
      .select('role')
      .eq('organization_id', organizationId)
      .eq('user_id', userId)
      .single()

    if (!member) {
      return NextResponse.json(
        { success: false, error: 'Not authorized' },
        { status: 403 }
      )
    }

    const policyType = request.nextUrl.searchParams.get('policyType') as any
    const subjectType = request.nextUrl.searchParams.get('subjectType') as any

    const policies = await getActivePolicies(organizationId, {
      policyType,
      subjectType,
    })

    return NextResponse.json({
      success: true,
      policies,
    })
  } catch (error) {
    console.error('Failed to get policies:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await requireAuth(request); if (!isAuthSuccess(auth)) return auth; const { userId } = auth
    const organizationId = params.id
    const body = await request.json()

    const supabase = await createClient()

    // Verify access
    const { data: member } = await supabase
      .from('organization_members')
      .select('role')
      .eq('organization_id', organizationId)
      .eq('user_id', userId)
      .single()

    if (!member || !['owner', 'admin'].includes(member.role)) {
      return NextResponse.json(
        { success: false, error: 'Not authorized' },
        { status: 403 }
      )
    }

    if (body.action === 'create') {
      const policy = await createAssertionPolicy(organizationId, body.policy)
      return NextResponse.json({ success: true, policy })
    }

    if (body.action === 'check' && body.subjectType && body.subjectReference) {
      const result = await checkPolicyRequirement(
        organizationId,
        body.subjectType,
        body.subjectReference,
        body.policyType
      )
      return NextResponse.json({ success: true, result })
    }

    return NextResponse.json(
      { success: false, error: 'Invalid action' },
      { status: 400 }
    )
  } catch (error) {
    console.error('Failed to process policy action:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
