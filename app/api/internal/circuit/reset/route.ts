/**
 * INTERNAL CIRCUIT BREAKER RESET — Admin endpoint
 * 
 * Resets a locked_open circuit breaker (requires admin).
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const
export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    // Verify admin access
    const authHeader = request.headers.get('authorization')
    const expectedSecret = process.env.INTERNAL_TELEMETRY_SECRET || process.env.CRON_SECRET
    if (expectedSecret && authHeader !== `Bearer ${expectedSecret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { organization_id, provider } = body

    if (!organization_id || !provider) {
      return NextResponse.json(
        { error: 'organization_id and provider required' },
        { status: 400 }
      )
    }

    const supabase = createServiceClient()

    // Reset circuit breaker
    await supabase
      .from('provider_circuit_breakers')
      .update({
        state: 'closed',
        failure_count_5m: 0,
        opened_at: null,
        last_open_at: null,
        open_count_1h: 0,
        locked_at: null,
        lock_reason: null,
        next_retry_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq('organization_id', organization_id)
      .eq('provider', provider)

    return NextResponse.json({
      success: true,
      message: `Circuit breaker reset for ${provider}`,
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Failed to reset circuit breaker'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
