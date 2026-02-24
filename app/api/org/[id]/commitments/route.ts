/**
 * COMMITMENT OWNERSHIP ENGINE - Commitments API
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, isAuthSuccess } from '@/lib/api-utils/auth'
import { createClient } from '@/lib/supabase/server'
import { getCommitments, createCommitment, recordCommitmentOccurrence } from '@/lib/commitment/commitment-model'
import { getTrustState } from '@/lib/commitment/trust-state'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await requireAuth(request)
    if (!isAuthSuccess(auth)) return auth
    const { userId } = auth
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

    const status = request.nextUrl.searchParams.get('status')
    const category = request.nextUrl.searchParams.get('category')

    const commitments = await getCommitments(organizationId, {
      status: status as any,
      category: category as any,
    })

    const trustState = await getTrustState(organizationId)

    return NextResponse.json({
      success: true,
      commitments,
      trustState,
    })
  } catch (error) {
    console.error('Failed to get commitments:', error)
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
    const auth = await requireAuth(request)
    if (!isAuthSuccess(auth)) return auth
    const { userId } = auth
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

    if (!member) {
      return NextResponse.json(
        { success: false, error: 'Not authorized' },
        { status: 403 }
      )
    }

    if (body.action === 'create') {
      const commitment = await createCommitment(organizationId, body.commitment)
      return NextResponse.json({ success: true, commitment })
    }

    if (body.action === 'record_occurrence' && body.commitmentId) {
      await recordCommitmentOccurrence(body.commitmentId, body.occurrence)
      return NextResponse.json({ success: true })
    }

    return NextResponse.json(
      { success: false, error: 'Invalid action' },
      { status: 400 }
    )
  } catch (error) {
    console.error('Failed to process commitment action:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
