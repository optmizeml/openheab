export const dynamic = 'force-dynamic'
/**
 * Audit Export API
 * PHASE 7: Enterprise / Teams Moat
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { exportAuditLogs } from '@/lib/executeos/enterprise-teams-prod'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(
  request: NextRequest,
  { params }: { params: { workspaceId: string } }
) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { startDate, endDate } = await request.json()

    if (!startDate || !endDate) {
      return NextResponse.json(
        { error: 'startDate and endDate required' },
        { status: 400 }
      )
    }

    const auditExport = await exportAuditLogs(
      params.workspaceId,
      user.id,
      startDate,
      endDate
    )

    return NextResponse.json({ export: auditExport })
  } catch (error: any) {
    console.error('Failed to export audit logs:', error)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}
