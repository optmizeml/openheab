/**
 * INTERNAL READY — Readiness check (DB connectivity + critical tables)
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    // Verify internal access
    const authHeader = request.headers.get('authorization')
    const expectedSecret = process.env.READY_SECRET || process.env.CRON_SECRET
    if (expectedSecret && authHeader !== `Bearer ${expectedSecret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = createServiceClient()

    // Check DB connectivity + critical tables exist
    const checks = {
      db_connected: false,
      critical_tables: [] as string[],
    }

    try {
      // Test query
      const { error } = await supabase.from('organizations').select('id').limit(1)
      checks.db_connected = !error

      // Check critical tables exist
      const criticalTables = [
        'organizations',
        'sidecar_device_registrations',
        'connector_execution_queue',
        'execution_feed_events',
        'pairing_sessions',
      ]

      for (const table of criticalTables) {
        const { error: tableError } = await supabase.from(table).select('id').limit(1)
        if (!tableError) {
          checks.critical_tables.push(table)
        }
      }
    } catch (e) {
      return NextResponse.json(
        { ok: false, error: 'Database check failed', checks },
        { status: 503 }
      )
    }

    const allCriticalTablesExist = checks.critical_tables.length === 5

    if (!checks.db_connected || !allCriticalTablesExist) {
      return NextResponse.json(
        { ok: false, checks },
        { status: 503 }
      )
    }

    return NextResponse.json({
      ok: true,
      checks,
      timestamp: new Date().toISOString(),
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Internal error'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
