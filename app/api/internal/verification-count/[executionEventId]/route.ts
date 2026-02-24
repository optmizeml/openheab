/**
 * ExecutionOS v2.4 — Internal-only metric: verification_count_per_event.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getVerificationCountPerEvent } from '@/lib/ecosystem/verification-log'

export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ executionEventId: string }> }
) {
  const auth = request.headers.get('authorization')
  const secret = process.env.CRON_SECRET || process.env.CLEARING_PUBLIC_SECRET
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const { executionEventId } = await params
  if (!executionEventId) {
    return NextResponse.json({ error: 'Missing execution_event_id' }, { status: 400 })
  }
  const supabase = createServiceClient()
  const count = await getVerificationCountPerEvent(supabase, executionEventId)
  return NextResponse.json({ verification_count_per_event: count })
}
