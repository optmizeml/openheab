/**
 * CRON — Pairing Session Garbage Collection
 * Deletes expired pairing sessions older than 24h
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    // Verify cron secret (if set)
    const authHeader = request.headers.get('authorization')
    const cronSecret = process.env.CRON_SECRET
    if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = createServiceClient()
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000)

    // Delete expired sessions older than 24h
    const { data, error } = await supabase
      .from('pairing_sessions')
      .delete()
      .or(`status.eq.expired,status.eq.claimed`)
      .lt('created_at', twentyFourHoursAgo.toISOString())
      .select('id')

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    const deletedCount = data?.length || 0

    return NextResponse.json({
      ok: true,
      deleted_count: deletedCount,
      deleted_at: new Date().toISOString(),
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Internal error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
