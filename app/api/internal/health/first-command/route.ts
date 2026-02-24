/**
 * V9 — Internal Health Check: First Command Success Rate
 * Admin-only endpoint to check if first command success < 60% over 24h
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { checkFirstCommandHealth24h } from '@/lib/metrics/v9-alerts'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    
    // TODO: Add admin check (for now, allow authenticated users)
    // const { data: member } = await supabase
    //   .from('organization_members')
    //   .select('role')
    //   .eq('user_id', user.id)
    //   .maybeSingle()
    // if (member?.role !== 'admin') {
    //   return NextResponse.json({ error: 'Admin only' }, { status: 403 })
    // }
    
    const health = await checkFirstCommandHealth24h(supabase)
    
    return NextResponse.json({
      healthy: health.healthy,
      success_rate: health.rate,
      threshold: 0.6,
      alert: health.alert,
    })
  } catch (e) {
    console.error('[FirstCommandHealth]', e)
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}
