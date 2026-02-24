/**
 * VNEL — Process accepted delegation intents (backup to in-request processing).
 * Picks up status=accepted, runs completion and emits execution.delegated.completed.
 */

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { processOneDelegatedIntent } from '@/lib/vnel/delegation-runner'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET() {
  const supabase = await createClient()
  const { data: rows } = await supabase
    .from('delegation_intents')
    .select('tracking_id')
    .eq('status', 'accepted')
    .order('created_at')
    .limit(20)

  let processed = 0
  for (const row of rows ?? []) {
    try {
      await processOneDelegatedIntent((row as any).tracking_id)
      processed++
    } catch (e) {
      console.warn('[VNEL] processOneDelegatedIntent failed', (row as any).tracking_id, e)
    }
  }

  return NextResponse.json({ processed, total: rows?.length ?? 0 })
}
