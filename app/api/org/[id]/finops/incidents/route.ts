/**
 * FINOPS ENTERPRISE SUITE - SLA & Incidents API
 * 
 * PHASE 6: Integrate SLA events and system incidents
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, isAuthSuccess } from '@/lib/api-utils/auth'
import { createClient } from '@/lib/supabase/server'
import { getSLAEvents } from '@/lib/enterprise/sla-events'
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

    // Get active system incidents
    const { data: incidents } = await supabase
      .from('system_incidents')
      .select('*')
      .is('resolved_at', null)
      .order('started_at', { ascending: false })
      .limit(10)

    // Get recent SLA events
    const slaEvents = await getSLAEvents(organizationId, undefined, 20)

    // Get domain reliability warnings
    const { data: reliabilityWarnings } = await supabase
      .from('domain_reliability_metrics')
      .select('domain, failure_count, total_runs')
      .eq('organization_id', organizationId)
      .gt('failure_count', 0)
      .order('updated_at', { ascending: false })
      .limit(10)

    const warnings = (reliabilityWarnings || []).map(metric => {
      const failureRate = metric.total_runs > 0 ? metric.failure_count / metric.total_runs : 0
      return {
        domain: metric.domain,
        failureRate,
        status: failureRate > 0.3 ? 'degraded' : 'warning',
        message: failureRate > 0.3
          ? 'High failure rate - guarantee may degrade'
          : 'Elevated failure rate - monitoring',
      }
    })

    return NextResponse.json({
      success: true,
      incidents: incidents || [],
      slaEvents: slaEvents || [],
      reliabilityWarnings: warnings,
    })
  } catch (error) {
    console.error('Failed to get incidents:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
