/**
 * FINOPS ENTERPRISE SUITE - Deployment Proof Pack API
 * 
 * PHASE 7: Generate and retrieve proof packs
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, isAuthSuccess } from '@/lib/api-utils/auth'
import { createClient } from '@/lib/supabase/server'
import { generateDeploymentProofPack, getDeploymentProofPack } from '@/lib/finops/deployment-proof'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await requireAuth(request); if (!isAuthSuccess(auth)) return auth; const { userId } = auth
    const organizationId = params.id

    // Verify user has access to org
    const supabase = await createClient()
    const { data: member } = await supabase
      .from('organization_members')
      .select('role')
      .eq('organization_id', organizationId)
      .eq('user_id', userId)
      .single()

    if (!member) {
      return NextResponse.json(
        { success: false, error: 'Not a member of this organization' },
        { status: 403 }
      )
    }

    const proofPack = await getDeploymentProofPack(organizationId)

    if (!proofPack) {
      return NextResponse.json(
        { success: false, error: 'Proof pack not found' },
        { status: 404 }
      )
    }

    return NextResponse.json({
      success: true,
      proofPack,
    })
  } catch (error) {
    console.error('Failed to get proof pack:', error)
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

    // Verify user is org admin/owner
    const supabase = await createClient()
    const { data: member } = await supabase
      .from('organization_members')
      .select('role')
      .eq('organization_id', organizationId)
      .eq('user_id', userId)
      .in('role', ['owner', 'admin'])
      .single()

    if (!member) {
      return NextResponse.json(
        { success: false, error: 'Not authorized' },
        { status: 403 }
      )
    }

    const proofPack = await generateDeploymentProofPack(organizationId)

    return NextResponse.json({
      success: true,
      proofPack,
    })
  } catch (error) {
    console.error('Failed to generate proof pack:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
