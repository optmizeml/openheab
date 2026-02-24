/**
 * PHASE 6: Watch feedback check-in
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { getLatestWatchCheckIn, shouldShowWatchFeedback, recordWatchCheckIn } from '@/lib/risk/watch-feedback'
import { getUnresolvedRiskSignals } from '@/lib/risk/passive-scan'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const shouldShow = await shouldShowWatchFeedback(userId)
  const latest = await getLatestWatchCheckIn(userId)
  
  return NextResponse.json({
    shouldShow,
    latestCheckIn: latest,
  })
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  // Count accounts
  const supabase = await createClient()
  const { count: accountsChecked } = await supabase
    .from('connector_accounts')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .is('deleted_at', null)

  // Count unresolved issues
  const signals = await getUnresolvedRiskSignals(userId)
  const issuesFound = signals.length

  await recordWatchCheckIn(userId, issuesFound, accountsChecked || 0)
  
  return NextResponse.json({
    success: true,
    issuesFound,
    accountsChecked: accountsChecked || 0,
  })
}
