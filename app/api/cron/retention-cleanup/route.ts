/**
 * V6 — Data Retention Cleanup Cron
 * Delete execution_metrics older than retention_days
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'

export const ROUTE_CLASS = 'INTERNAL' as const
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    // Verify cron secret (add in production)
    const authHeader = request.headers.get('authorization')
    if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    
    const service = createServiceClient()
    
    // Get all org data settings
    const { data: orgSettings } = await service
      .from('org_data_settings')
      .select('organization_id, retention_days')
    
    if (!orgSettings || orgSettings.length === 0) {
      return NextResponse.json({ cleaned: 0 })
    }
    
    let totalCleaned = 0
    
    for (const setting of orgSettings) {
      const orgId = (setting as { organization_id: string; retention_days: number }).organization_id
      const retentionDays = (setting as { organization_id: string; retention_days: number }).retention_days || 90
      
      const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000).toISOString()
      
      // Delete old metrics
      const { data: deleted } = await service
        .from('execution_metrics')
        .delete()
        .lt('created_at', cutoff)
        .select('id')
      
      totalCleaned += deleted?.length || 0
    }
    
    return NextResponse.json({ cleaned: totalCleaned })
  } catch (error) {
    return NextResponse.json({ error: 'Cleanup failed' }, { status: 500 })
  }
}
