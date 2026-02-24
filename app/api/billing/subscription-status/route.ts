/**
 * Get current subscription status
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { StripeAdapter } from '@/lib/billing/stripe-adapter'
import { isInGracePeriod } from '@/lib/billing/grace-period'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const adapter = new StripeAdapter()
  const status = await adapter.getSubscriptionStatus(userId)
  const inGracePeriod = await isInGracePeriod(userId)
  
  // Get grace period end time if in grace period
  let gracePeriodEndsAt: string | undefined
  if (inGracePeriod) {
    const supabase = await createClient()
    const { data: subscription } = await supabase
      .from('subscriptions')
      .select('grace_period_ends_at')
      .eq('user_id', userId)
      .single()
    
    gracePeriodEndsAt = subscription?.grace_period_ends_at
  }
  
  return NextResponse.json({
    subscription: status,
    inGracePeriod,
    gracePeriodEndsAt,
  })
}
