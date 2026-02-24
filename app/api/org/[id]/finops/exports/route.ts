/**
 * FINOPS ENTERPRISE SUITE - Exports API
 * 
 * PHASE 5: Export endpoints for finance teams
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, isAuthSuccess } from '@/lib/api-utils/auth'
import { createClient } from '@/lib/supabase/server'
import { exportInvoiceIndex, exportRenewalLog, exportSavingsLedger } from '@/lib/finops/exports'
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

    const searchParams = request.nextUrl.searchParams
    const exportType = searchParams.get('type') || 'invoices'

    let csv: string
    let filename: string

    switch (exportType) {
      case 'invoices':
        csv = await exportInvoiceIndex(organizationId)
        filename = `invoice-index-${organizationId}-${new Date().toISOString().split('T')[0]}.csv`
        break
      case 'renewals':
        csv = await exportRenewalLog(organizationId)
        filename = `renewal-log-${organizationId}-${new Date().toISOString().split('T')[0]}.csv`
        break
      case 'savings':
        csv = await exportSavingsLedger(organizationId)
        filename = `savings-ledger-${organizationId}-${new Date().toISOString().split('T')[0]}.csv`
        break
      default:
        return NextResponse.json(
          { success: false, error: 'Invalid export type' },
          { status: 400 }
        )
    }

    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    })
  } catch (error) {
    console.error('Failed to export:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
