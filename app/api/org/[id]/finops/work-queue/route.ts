/**
 * FINOPS ENTERPRISE SUITE - Work Queue API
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

    // Get needs_you runs for org
    const { data: needsYou } = await supabase
      .from('execution_runs')
      .select(`
        id,
        status,
        started_at,
        metadata,
        goals!inner(organization_id, intent_text)
      `)
      .eq('goals.organization_id', organizationId)
      .eq('status', 'needs_you')
      .order('started_at', { ascending: false })
      .limit(20)

    const items = (needsYou || []).map(run => ({
      id: run.id,
      description: (run.goals as any)?.intent_text || 'Action requires approval',
      assignedTo: (run.metadata as any)?.assignedTo,
      createdAt: run.started_at,
    }))

    return NextResponse.json({
      success: true,
      items,
    })
  } catch (error) {
    console.error('Failed to get work queue:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
