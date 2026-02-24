/**
 * PROTOCOL GUARDIAN — Cron Endpoint
 * GET /api/cron/protocol-guardian
 * Runs full guardian audit and stores report.
 */

import { NextRequest, NextResponse } from 'next/server'
import { runFullGuardianAudit } from '@/lib/guardian/orchestrator'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export async function GET(request: NextRequest) {
  try {
    // Verify cron secret (if configured)
    const authHeader = request.headers.get('authorization')
    const cronSecret = process.env.CRON_SECRET
    
    if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    
    // Run full audit
    const report = await runFullGuardianAudit('cron')
    
    return NextResponse.json({
      success: true,
      report: {
        status: report.status,
        summary: report.summary,
        checked_at: report.checked_at,
        recommended_action: report.recommended_action,
      },
    })
  } catch (e) {
    console.error('[Protocol Guardian] Cron failed:', e)
    return NextResponse.json(
      {
        error: 'Protocol Guardian audit failed',
        message: (e as Error).message,
      },
      { status: 500 }
    )
  }
}
