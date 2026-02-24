/**
 * V6 — SLA Metrics (Enterprise Feature)
 * average completion time, success rate, drift resolution rate
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { checkOrgRole } from '@/lib/rbac/v6-role-check'
import { isSoloMode } from '@/lib/org/v7-profile-type'
import { getExecutionMetricsSummary } from '@/lib/observability/execution-metrics'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    
    const { id: organizationId } = await params
    
    // V7: Hide for solo mode
    const soloMode = await isSoloMode(supabase, organizationId)
    if (soloMode) {
      return NextResponse.json({ error: 'Not available' }, { status: 404 })
    }
    
    // Check RBAC: admin, owner, or operator
    const roleCheck = await checkOrgRole(supabase, user.id, organizationId, ['admin', 'owner', 'operator'])
    if (!roleCheck.allowed) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    
    const service = createServiceClient()
    
    // Get execution metrics
    const metrics = await getExecutionMetricsSummary(service, organizationId, 30)
    
    // Get drift resolution rate
    const { data: driftEvents } = await service
      .from('execution_events')
      .select('status')
      .eq('organization_id', organizationId)
      .eq('kind', 'drift')
      .gte('created_at', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString())
    
    const totalDrifts = driftEvents?.length || 0
    const resolvedDrifts = driftEvents?.filter((e: any) => e.status === 'resolved').length || 0
    const driftResolutionRate = totalDrifts > 0 ? resolvedDrifts / totalDrifts : 0
    
    return NextResponse.json({
      organization_id: organizationId,
      period_days: 30,
      average_completion_time_ms: metrics.average_duration_ms,
      success_rate: metrics.success_rate,
      timeout_rate: metrics.timeout_rate,
      drift_resolution_rate: driftResolutionRate,
      total_executions: metrics.total_executions,
    })
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch SLA metrics' }, { status: 500 })
  }
}
