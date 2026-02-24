/**
 * PHASE 2: Audit Export Endpoint
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { requireOrganizationPermission } from '@/lib/organizations/permissions'
import { generateAuditExport, auditRowsToCSV } from '@/lib/enterprise/audit-export'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const organizationId = params.id

  // Check permission (viewers can export audit)
  try {
    await requireOrganizationPermission(userId, organizationId, 'canViewActivity')
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Permission denied' },
      { status: 403 }
    )
  }

  const { searchParams } = new URL(request.url)
  const startDate = searchParams.get('startDate')
    ? new Date(searchParams.get('startDate')!)
    : undefined
  const endDate = searchParams.get('endDate')
    ? new Date(searchParams.get('endDate')!)
    : undefined

  try {
    const rows = await generateAuditExport(organizationId, startDate, endDate)
    const csv = auditRowsToCSV(rows)
    
    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': `attachment; filename="audit-export-${organizationId}-${new Date().toISOString().split('T')[0]}.csv"`,
      },
    })
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to generate audit export' },
      { status: 500 }
    )
  }
}
