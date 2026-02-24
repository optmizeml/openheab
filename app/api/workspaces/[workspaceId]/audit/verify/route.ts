export const dynamic = 'force-dynamic'
/**
 * Audit Verification API
 * PHASE 7: Enterprise / Teams Moat
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { verifyAuditExport } from '@/lib/executeos/enterprise-teams-prod'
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

    const exportData = await request.json()

    const verification = await verifyAuditExport(exportData)

    return NextResponse.json({ verification })
  } catch (error: any) {
    console.error('Failed to verify audit export:', error)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}
