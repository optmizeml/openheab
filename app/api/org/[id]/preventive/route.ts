/**
 * PREVENTIVE OPERATIONS BRAIN - API Endpoints
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, isAuthSuccess } from '@/lib/api-utils/auth'
import { createClient } from '@/lib/supabase/server'
import { getPredictedEvents } from '@/lib/preventive/predicted-event'
import { detectSignalsAndPredict } from '@/lib/preventive/signal-detection'
import { processPredictedEvents } from '@/lib/preventive/intervention-engine'
import { checkPreventiveAuthority, setPreventiveAuthority } from '@/lib/preventive/authority-rules'
import type { PreventiveAuthority } from '@/lib/preventive/authority-rules'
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

    const searchParams = request.nextUrl.searchParams
    const status = searchParams.get('status') as any
    const category = searchParams.get('category') as any

    const events = await getPredictedEvents(organizationId, { status, category })

    return NextResponse.json({
      success: true,
      events,
    })
  } catch (error) {
    console.error('Failed to get predicted events:', error)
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

    if (action === 'detect_signals') {
      await detectSignalsAndPredict(organizationId)
      return NextResponse.json({ success: true })
    }

    if (action === 'process_events') {
      await processPredictedEvents(organizationId)
      return NextResponse.json({ success: true })
    }

    if (action === 'set_authority' && body.category && body.authority) {
      await setPreventiveAuthority(organizationId, body.category, body.authority)
      return NextResponse.json({ success: true })
    }

    return NextResponse.json(
      { success: false, error: 'Invalid action' },
      { status: 400 }
    )
  } catch (error) {
    console.error('Failed to process preventive action:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
