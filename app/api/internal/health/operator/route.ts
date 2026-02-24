/**
 * V8/V9 — Internal Operator Health Endpoint
 * V9: Added first_command_success rate alert threshold
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getOperatorHealthMetrics } from '@/lib/observability/v8-metrics'
import { createServiceClient } from '@/lib/supabase/service'

export const ROUTE_CLASS = 'INTERNAL' as const
export const dynamic = 'force-dynamic'

/**
 * V9: Check first command success rate (24h rolling)
 */
async function getFirstCommandSuccessRate24h(orgId: string): Promise<number> {
  const service = createServiceClient()
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  
  const { data: metrics } = await service
    .from('growth_events')
    .select('event_type')
    .eq('org_id_hash', orgId.substring(0, 16)) // Simplified hash
    .gte('created_at', cutoff)
    .in('event_type', ['first_command_started', 'first_command_success'])
  
  if (!metrics || metrics.length === 0) {
    return 1.0 // Default to 100% if no data
  }
  
  const started = metrics.filter((m) => m.event_type === 'first_command_started').length
  const successful = metrics.filter((m) => m.event_type === 'first_command_success').length
  
  if (started === 0) return 1.0
  return successful / started
}

export async function GET(request: NextRequest) {
  try {
    // Internal-only endpoint (add auth check in production)
    const supabase = await createClient()
    
    const { searchParams } = new URL(request.url)
    const orgId = searchParams.get('org_id')
    
    if (!orgId) {
      return NextResponse.json({ error: 'org_id required' }, { status: 400 })
    }
    
    const metrics = await getOperatorHealthMetrics(supabase, orgId)
    
    // V9: Add first command success rate and alert threshold
    const firstCommandSuccessRate = await getFirstCommandSuccessRate24h(orgId)
    const firstCommandThreshold = 0.6 // 60%
    const firstCommandAlert = firstCommandSuccessRate < firstCommandThreshold
    
    return NextResponse.json({
      organization_id: orgId,
      metrics: {
        ...metrics,
        first_command_success_rate_24h: firstCommandSuccessRate,
        first_command_alert: firstCommandAlert,
        first_command_threshold: firstCommandThreshold,
      },
      timestamp: new Date().toISOString(),
    })
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to fetch health metrics' },
      { status: 500 }
    )
  }
}
