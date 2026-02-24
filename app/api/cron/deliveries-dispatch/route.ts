/**
 * COUNTERPARTY ADOPTION LAYER — Delivery dispatch CRON
 * Lock pending -> running, process with backoff; after max attempts mark failed (last_error stored).
 * Env: DELIVERY_BATCH=50
 */

import { NextResponse } from 'next/server'
import { getAndLockPendingDeliveries, recordDeliveryOutcome } from '@/lib/deliveries/queue'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const BATCH = Math.min(Number(process.env.DELIVERY_BATCH) || 50, 100)

export async function GET() {
  const deliveries = await getAndLockPendingDeliveries(BATCH)
  let sent = 0
  let failed = 0

  for (const d of deliveries) {
    try {
      const res = await fetch(d.destinationUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(d.payload),
      })
      if (res.ok) {
        await recordDeliveryOutcome(d.id, true)
        sent++
      } else {
        const errMsg = `HTTP ${res.status}`
        await recordDeliveryOutcome(d.id, false, errMsg)
        failed++
      }
    } catch (e) {
      const errMsg = (e as Error).message
      await recordDeliveryOutcome(d.id, false, errMsg)
      failed++
    }
  }

  return NextResponse.json({
    processed: deliveries.length,
    sent,
    failed,
  })
}
