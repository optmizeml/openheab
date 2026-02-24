/**
 * PHASE 3: Activate guard from suggestion (single-click)
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { getUnresolvedRiskSignals } from '@/lib/risk/passive-scan'
import { riskSignalToGuardSuggestion, createGuardFromSuggestion } from '@/lib/risk/guard-suggestions'
import { trackEvent } from '@/lib/analytics/events'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const body = await request.json()
  const { riskSignalId } = body

  if (!riskSignalId) {
    return NextResponse.json({ error: 'riskSignalId required' }, { status: 400 })
  }

  // Get the risk signal
  const signals = await getUnresolvedRiskSignals(userId)
  const signal = signals.find(s => s.id === riskSignalId)

  if (!signal) {
    return NextResponse.json({ error: 'Risk signal not found' }, { status: 404 })
  }

  // Convert to suggestion and create guard
  const suggestion = riskSignalToGuardSuggestion(signal)
  const { guardId, goalId } = await createGuardFromSuggestion(userId, suggestion)

  // Track first guard created
  const supabase = await createClient()
  const { count: guardCount } = await supabase
    .from('responsibilities')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
  
  if (guardCount === 1) {
    await trackEvent('first_guard_created', `session_${userId}`, userId)
  }

  return NextResponse.json({
    success: true,
    guardId,
    goalId,
  })
}
