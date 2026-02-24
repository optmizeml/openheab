/**
 * V6 — Health Endpoint for Job Backlog
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'

export const ROUTE_CLASS = 'INTERNAL' as const
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const service = createServiceClient()
    
    // Get queue stats by organization
    const { data: queueStats } = await service
      .from('execution_jobs_v6')
      .select('organization_id, status')
    
    if (!queueStats) {
      return NextResponse.json({ backlog: [] })
    }
    
    // Group by organization
    const orgStats: Record<string, { queued: number; running: number; failed: number; dead_letter: number }> = {}
    
    for (const job of queueStats) {
      const orgId = (job as { organization_id: string; status: string }).organization_id
      const status = (job as { organization_id: string; status: string }).status
      
      if (!orgStats[orgId]) {
        orgStats[orgId] = { queued: 0, running: 0, failed: 0, dead_letter: 0 }
      }
      
      if (status === 'queued') orgStats[orgId].queued++
      else if (status === 'running') orgStats[orgId].running++
      else if (status === 'failed') orgStats[orgId].failed++
      else if (status === 'dead_letter') orgStats[orgId].dead_letter++
    }
    
    const backlog = Object.entries(orgStats).map(([orgId, stats]) => ({
      organization_id: orgId,
      ...stats,
    }))
    
    return NextResponse.json({ backlog })
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch backlog' }, { status: 500 })
  }
}
