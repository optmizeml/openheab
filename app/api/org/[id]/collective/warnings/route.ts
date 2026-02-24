/**
 * COLLECTIVE INTELLIGENCE ENGINE - Early Warnings API
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { createClient } from '@/lib/supabase/server'
import { getActiveEarlyWarnings } from '@/lib/collective/early-warning'
import { executePreemptiveStrategies } from '@/lib/collective/preemptive-strategies'
import { recordPatternOutcome } from '@/lib/collective/confidence-learning'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await requireAuth(request)
    if ('userId' in auth === false) return auth as NextResponse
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

    const warnings = await getActiveEarlyWarnings(organizationId)

    return NextResponse.json({
      success: true,
      warnings,
    })
  } catch (error) {
    console.error('Failed to get early warnings:', error)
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
    if ('userId' in auth === false) return auth as NextResponse
    const { userId } = auth
    const organizationId = params.id
    const body = await request.json()
    const { action, warningId } = body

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

    if (action === 'prepare' && warningId) {
      // Get warning
      const { data: warning } = await supabase
        .from('early_warnings')
        .select('*')
        .eq('id', warningId)
        .eq('organization_id', organizationId)
        .single()

      if (!warning) {
        return NextResponse.json(
          { success: false, error: 'Warning not found' },
          { status: 404 }
        )
      }

      await executePreemptiveStrategies(organizationId, mapToEarlyWarning(warning))
      return NextResponse.json({ success: true })
    }

    if (action === 'record_outcome' && warningId && body.outcome) {
      await recordPatternOutcome(warningId, body.outcome)
      return NextResponse.json({ success: true })
    }

    return NextResponse.json(
      { success: false, error: 'Invalid action' },
      { status: 400 }
    )
  } catch (error) {
    console.error('Failed to process warning action:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}

// Helper function
function mapToEarlyWarning(row: any): any {
  return {
    id: row.id,
    organizationId: row.organization_id,
    patternId: row.pattern_id,
    likelihood: parseFloat(row.likelihood),
    expectedTime: new Date(row.expected_time),
    recommendedPreparation: row.recommended_preparation,
    status: row.status,
    createdAt: new Date(row.created_at),
    resolvedAt: row.resolved_at ? new Date(row.resolved_at) : undefined,
  }
}
