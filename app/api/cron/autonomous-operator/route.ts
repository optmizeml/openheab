/**
 * AUTONOMOUS OPERATOR CORE — CRON: Execute retries + re-verification
 * Runs case retries (creates goal+run, enqueues pipeline) and processes re-verification schedules.
 */

import { NextRequest, NextResponse } from 'next/server'
import { runCaseRetries } from '@/lib/autonomous/case-runner'
import { runReVerificationMonitor } from '@/lib/autonomous/re-verification-monitor'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const retryResult = await runCaseRetries(20)
    const rev = await runReVerificationMonitor()

    return NextResponse.json({
      success: true,
      caseRetries: {
        processed: retryResult.processed,
        enqueued: retryResult.enqueued,
        errors: retryResult.errors,
      },
      reVerification: {
        schedulesChecked: rev.schedulesChecked,
        casesReopened: rev.casesReopened,
        casesDueForRetry: rev.casesDueForRetry,
      },
    })
  } catch (error) {
    console.error('Autonomous operator CRON failed:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
