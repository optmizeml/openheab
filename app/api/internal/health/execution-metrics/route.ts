/**
 * V6 — Internal Health Endpoint for Execution Metrics
 * Internal-only, no PII
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getExecutionMetricsSummary } from '@/lib/observability/execution-metrics'

export const ROUTE_CLASS = 'INTERNAL' as const
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    // Internal-only endpoint (add auth check in production)
    const service = createServiceClient()
    
    // Get metrics for last 24 hours
    const { searchParams } = new URL(request.url)
    const orgId = searchParams.get('org_id')
    const days = parseInt(searchParams.get('days') || '1', 10)
    
    if (!orgId) {
      return NextResponse.json({ error: 'org_id required' }, { status: 400 })
    }
    
    const metrics = await getExecutionMetricsSummary(service, orgId, days)
    
    return NextResponse.json({
      organization_id: orgId,
      period_days: days,
      metrics,
    })
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to fetch metrics' },
      { status: 500 }
    )
  }
}
