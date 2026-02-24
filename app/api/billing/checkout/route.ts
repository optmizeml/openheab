/**
 * PHASE 3: Create Checkout Session
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { StripeAdapter } from '@/lib/billing/stripe-adapter'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const body = await request.json()
  const { planId } = body

  if (!planId || !['pro', 'elite'].includes(planId)) {
    return NextResponse.json({ error: 'Invalid plan ID' }, { status: 400 })
  }

  const baseUrl = request.headers.get('origin') || 'http://localhost:3000'
  const successUrl = `${baseUrl}/app/continue?success=true`
  const cancelUrl = `${baseUrl}/app/continue?canceled=true`

  try {
    const adapter = new StripeAdapter()
    const session = await adapter.createCheckoutSession(userId, planId, successUrl, cancelUrl)
    
    return NextResponse.json({ sessionUrl: session.url })
  } catch (error: any) {
    console.error('Failed to create checkout session:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to create checkout session' },
      { status: 500 }
    )
  }
}
