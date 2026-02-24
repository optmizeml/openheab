/**
 * FINOPS ENTERPRISE SUITE - Savings API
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

    // Get value ledger entries for org
    const { data: allSavings } = await supabase
      .from('value_ledger')
      .select('value_amount, created_at, goals!inner(organization_id)')
      .eq('goals.organization_id', organizationId)

    const totalValue = allSavings?.reduce((sum, entry) => sum + (entry.value_amount || 0), 0) || 0

    // This month
    const thisMonthStart = new Date()
    thisMonthStart.setDate(1)
    thisMonthStart.setHours(0, 0, 0, 0)

    const thisMonthSavings = allSavings?.filter(
      entry => new Date(entry.created_at) >= thisMonthStart
    ) || []

    const thisMonthValue = thisMonthSavings.reduce((sum, entry) => sum + (entry.value_amount || 0), 0)

    return NextResponse.json({
      success: true,
      savings: {
        totalValue,
        thisMonth: thisMonthValue,
      },
    })
  } catch (error) {
    console.error('Failed to get savings:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
