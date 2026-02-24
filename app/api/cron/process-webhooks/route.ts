/**
 * PHASE 2: Process Pending Webhooks (Cron Job)
 */

import { NextRequest, NextResponse } from 'next/server'
import { processPendingWebhooks } from '@/lib/integrations/webhooks'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export async function POST(request: NextRequest) {
  // Verify cron secret
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    await processPendingWebhooks()
    return NextResponse.json({ success: true })
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to process webhooks' },
      { status: 500 }
    )
  }
}
