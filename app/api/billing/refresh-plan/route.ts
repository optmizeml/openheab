export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { refreshPlanFromStripe } from '@/lib/billing/refresh-plan'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * POST /api/billing/refresh-plan
 * Auth required. Optionally pass session_id (Stripe checkout session) to refresh from session.
 * Updates user_subscriptions and returns normalized plan tier.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let sessionId: string | null = null
  try {
    const body = await request.json().catch(() => ({}))
    sessionId = body.session_id ?? body.sessionId ?? null
  } catch {
    // no body ok
  }

  try {
    const { planId, planTier, status } = await refreshPlanFromStripe(user.id, sessionId)
    return NextResponse.json({
      planId,
      planTier,
      status,
    })
  } catch (error: any) {
    console.error('refresh-plan failed:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
