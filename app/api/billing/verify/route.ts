/**
 * PHASE 3: Verify Subscription After Payment
 * 
 * Called after successful checkout to verify subscription
 * and activate entitlements
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { StripeAdapter } from '@/lib/billing/stripe-adapter'
import { activatePlanEntitlements } from '@/lib/billing/entitlements'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const supabase = await createClient()
  const adapter = new StripeAdapter()
  
  // Get subscription status
  const status = await adapter.getSubscriptionStatus(userId)
  
  if (!status || status.status !== 'active') {
    return NextResponse.json(
      { error: 'No active subscription found' },
      { status: 400 }
    )
  }
  
  // Activate entitlements for the plan
  await activatePlanEntitlements(userId, status.planId)
  
  // Resume paused responsibilities
  await supabase
    .from('responsibilities')
    .update({
      state: 'stable',
      paused_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', userId)
    .eq('state', 'paused')
  
  return NextResponse.json({ 
    success: true,
    planId: status.planId,
    message: 'Subscription verified and entitlements activated',
  })
}
