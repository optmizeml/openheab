/**
 * FINOPS ENTERPRISE SUITE - Guarantees Summary API
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, isAuthSuccess } from '@/lib/api-utils/auth'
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

    // Get guarantees
    const { data: guarantees } = await supabase
      .from('guarantees')
      .select('status')
      .eq('organization_id', organizationId)

    const summary = {
      active: guarantees?.filter(g => g.status === 'active').length || 0,
      watching: guarantees?.filter(g => g.status === 'watching').length || 0,
      degraded: guarantees?.filter(g => g.status === 'degraded').length || 0,
      broken: guarantees?.filter(g => g.status === 'broken').length || 0,
    }

    return NextResponse.json({
      success: true,
      summary,
    })
  } catch (error) {
    console.error('Failed to get guarantees:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
