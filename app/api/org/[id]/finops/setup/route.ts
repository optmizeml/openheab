/**
 * FINOPS ENTERPRISE SUITE - Setup API
 * 
 * PHASE 2: Onboarding wizard endpoints
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, isAuthSuccess } from '@/lib/api-utils/auth'
import { initializeOnboarding, completeOnboardingStep, connectVendor } from '@/lib/finops/onboarding-wizard'
import { createClient } from '@/lib/supabase/server'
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

    const state = await initializeOnboarding(organizationId, userId)

    return NextResponse.json({
      success: true,
      state,
    })
  } catch (error) {
    console.error('Failed to initialize onboarding:', error)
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
    const { action, step, data } = body

    if (action === 'complete_step') {
      const result = await completeOnboardingStep(organizationId, step, data)
      return NextResponse.json(result)
    }

    if (action === 'connect_vendor') {
      const { domain, name } = data
      const result = await connectVendor(organizationId, userId, domain, name)
      return NextResponse.json(result)
    }

    return NextResponse.json(
      { success: false, error: 'Invalid action' },
      { status: 400 }
    )
  } catch (error) {
    console.error('Failed to process setup action:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
