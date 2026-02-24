/**
 * Watchdog Cron Job
 * Runs every 60s (recommended). Run on deploy for immediate orphan recovery.
 * - runRunWatchdog: crash recovery (re-emit STILL_WORKING, setNeedsYouTerminal if over limit)
 * - runWatchdog: legacy stuck-run detection
 */

import { NextRequest, NextResponse } from 'next/server'
import { runWatchdog } from '@/lib/executeos/watchdogs'
import { runRunWatchdog } from '@/lib/executeos/run-watchdog'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  const cronSecret = process.env.CRON_SECRET

  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    // Run watchdog every 60s (recommended cron). First hit after deploy recovers orphan runs.
    const runResult = await runRunWatchdog()
    let legacyResult: Record<string, unknown> = {}
    try {
      legacyResult = (await runWatchdog()) as Record<string, unknown>
    } catch {
      // Legacy watchdog optional
    }
    return NextResponse.json({
      ok: true,
      message: 'Watchdog check completed',
      runWatchdog: runResult,
      ...legacyResult,
      timestamp: new Date().toISOString(),
    })
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Watchdog check failed' },
      { status: 500 }
    )
  }
}
