/**
 * PART 6: Value Summary API
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { calculateValueLedger } from '@/lib/executeos/value-ledger'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const valueData = await calculateValueLedger(userId)
  const supabase = await createClient()
  
  // Get today's activity for daily summary
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  
  const { count: accountsChecked } = await supabase
    .from('execution_runs')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('started_at', today.toISOString())
  
  const { count: issuesHandled } = await supabase
    .from('execution_runs')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('status', 'completed')
    .gte('ended_at', today.toISOString())
  
  const dailySummary = accountsChecked && accountsChecked > 0
    ? `ExecutionOS checked ${accountsChecked} account${accountsChecked !== 1 ? 's' : ''} and handled ${issuesHandled || 0} issue${(issuesHandled || 0) !== 1 ? 's' : ''} automatically`
    : undefined
  
  return NextResponse.json({
    monthlyMoneySaved: valueData.last30Days.moneySaved,
    monthlyTimeSaved: valueData.last30Days.timeSavedHours,
    dailySummary,
  })
}
