/**
 * OUTCOME OWNERSHIP MODE — Internal UI Route
 * 
 * GET /api/org/[id]/outcomes
 * 
 * Returns list of OutcomeOwnership objects for UI display.
 * 
 * IMPORTANT: This is an INTERNAL UI route only.
 * External integrators must use OperationalState SSE/query/replay endpoints.
 * This route aggregates protocol truth for user-facing display.
 */

import { NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { computeOwnedOutcomes } from '@/lib/oom/outcome-ownership'
import { respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return respondError('Unauthorized', 401)
    }

    const { id: organizationId } = await params

    // Verify user is member of organization
    const { data: orgMember } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('organization_id', organizationId)
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle()

    if (!orgMember) {
      return respondError('Organization not found or access denied', 403)
    }

    // Compute owned outcomes
    const outcomes = await computeOwnedOutcomes(organizationId)

    // Check guardian status for UI banner
    let guardianStatus = 'normal'
    try {
      const { data: guardianState } = await supabase
        .from('system_protocol_state')
        .select('mode')
        .limit(1)
        .maybeSingle()
      
      if (guardianState?.mode === 'halted' || guardianState?.mode === 'frozen') {
        guardianStatus = guardianState.mode
      }
    } catch (e) {
      // Table might not exist
    }

    // Return as JSON array (internal UI route - not OperationalState)
    // This is allowed because it's internal UI aggregation, not external API
    return new Response(JSON.stringify(outcomes), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'X-ExecutionOS-Route-Type': 'internal-ui',
        'X-ExecutionOS-External-API': 'false',
        'X-ExecutionOS-Guardian-Status': guardianStatus,
      },
    })
  } catch (error: any) {
    console.error('[Outcomes] Failed:', error)
    return respondError(error.message || 'Failed to compute outcomes', 500)
  }
}
