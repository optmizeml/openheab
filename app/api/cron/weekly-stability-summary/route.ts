/**
 * V8 — Weekly Stability Summary Cron Job
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { computeWeeklySummary, storeWeeklySummary } from '@/lib/retention/v8-weekly-summary'

export const ROUTE_CLASS = 'INTERNAL' as const
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    // Verify cron secret
    const authHeader = request.headers.get('authorization')
    if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    
    const service = createServiceClient()
    
    // Get all solo organizations
    const { data: orgs } = await service
      .from('organizations')
      .select('id')
      .eq('profile_type', 'solo')
    
    if (!orgs || orgs.length === 0) {
      return NextResponse.json({ processed: 0 })
    }
    
    // Calculate week start (Monday)
    const now = new Date()
    const dayOfWeek = now.getDay()
    const daysToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1
    const weekStart = new Date(now)
    weekStart.setDate(weekStart.getDate() - daysToMonday)
    weekStart.setHours(0, 0, 0, 0)
    
    let processed = 0
    
    for (const org of orgs) {
      const orgId = (org as { id: string }).id
      
      try {
        const summary = await computeWeeklySummary(service, orgId, weekStart)
        await storeWeeklySummary(service, orgId, weekStart, summary)
        processed++
      } catch (error) {
        console.error(`Failed to process weekly summary for org ${orgId}:`, error)
      }
    }
    
    return NextResponse.json({ processed })
  } catch (error) {
    return NextResponse.json({ error: 'Failed to process weekly summaries' }, { status: 500 })
  }
}
