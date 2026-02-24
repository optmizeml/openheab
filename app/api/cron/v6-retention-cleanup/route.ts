/**
 * V6 — Nightly Retention Cleanup Cron
 * DELETE execution_metrics older than retention_days
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'

export const ROUTE_CLASS = 'INTERNAL' as const
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const service = createServiceClient()
    
    // Get all org settings
    const { data: settings } = await service
      .from('org_data_settings')
      .select('organization_id, retention_days')
    
    if (!settings || settings.length === 0) {
      return NextResponse.json({ cleaned: 0, message: 'No orgs with settings' })
    }
    
    let totalCleaned = 0
    
    for (const setting of settings) {
      const orgId = (setting as { organization_id: string }).organization_id
      const retentionDays = (setting as { retention_days: number }).retention_days ?? 90
      
      const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000).toISOString()
      
      // Hash org ID to match metrics
      const { createHash } = await import('crypto')
      const orgHash = createHash('sha256').update(orgId).digest('hex').substring(0, 16)
      
      const { data: deleted } = await service
        .from('execution_metrics')
        .delete()
        .eq('org_id_hash', orgHash)
        .lt('created_at', cutoff)
        .select('id')

      totalCleaned += Array.isArray(deleted) ? deleted.length : 0
    }
    
    return NextResponse.json({
      cleaned: totalCleaned,
      message: `Cleaned ${totalCleaned} metrics older than retention periods`,
    })
  } catch (error) {
    return NextResponse.json({ error: 'Cleanup failed' }, { status: 500 })
  }
}
