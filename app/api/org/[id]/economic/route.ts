/**
 * ECONOMIC CONTROL ENGINE - Economic API
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, isAuthSuccess } from '@/lib/api-utils/auth'
import { createClient } from '@/lib/supabase/server'
import { generateStateSnapshot } from '@/lib/economic/state-snapshot'
import { generateTrajectoryForecast } from '@/lib/economic/trajectory-forecast'
import { initializeControlObjectives, updateObjectiveCurrentValues } from '@/lib/economic/control-objectives'
import { generateAdjustmentPlan, executeAdjustmentPlan } from '@/lib/economic/adjustment-engine'
import { getEconomicDashboard } from '@/lib/economic/user-experience'
import { checkEconomicAuthority, setEconomicAuthority } from '@/lib/economic/authority-rules'
import type { EconomicAuthority } from '@/lib/economic/authority-rules'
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

    const searchParams = request.nextUrl.searchParams
    const view = searchParams.get('view') || 'dashboard'

    if (view === 'dashboard') {
      const dashboard = await getEconomicDashboard(organizationId)
      return NextResponse.json({
        success: true,
        dashboard,
      })
    }

    return NextResponse.json(
      { success: false, error: 'Invalid view' },
      { status: 400 }
    )
  } catch (error) {
    console.error('Failed to get economic data:', error)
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
    const { action } = body

    const supabase = await createClient()

    // Verify access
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

    if (action === 'generate_snapshot') {
      const snapshot = await generateStateSnapshot(organizationId)
      return NextResponse.json({ success: true, snapshot })
    }

    if (action === 'generate_forecast') {
      const horizon = body.horizon || '30d'
      const forecast = await generateTrajectoryForecast(organizationId, horizon)
      return NextResponse.json({ success: true, forecast })
    }

    if (action === 'initialize_objectives') {
      await initializeControlObjectives(organizationId)
      await updateObjectiveCurrentValues(organizationId)
      return NextResponse.json({ success: true })
    }

    if (action === 'generate_plan') {
      const plan = await generateAdjustmentPlan(organizationId)
      return NextResponse.json({ success: true, plan })
    }

    if (action === 'execute_plan' && body.planId) {
      await executeAdjustmentPlan(body.planId)
      return NextResponse.json({ success: true })
    }

    if (action === 'set_authority' && body.authority) {
      await setEconomicAuthority(organizationId, body.authority)
      return NextResponse.json({ success: true })
    }

    return NextResponse.json(
      { success: false, error: 'Invalid action' },
      { status: 400 }
    )
  } catch (error) {
    console.error('Failed to process economic action:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
