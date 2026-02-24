export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { useReferralCode as applyReferralCode } from '@/lib/executeos/distribution-engine'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { referralCode } = body

    if (!referralCode) {
      return NextResponse.json({ error: 'Referral code required' }, { status: 400 })
    }

    await applyReferralCode(referralCode, user.id)

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('Failed to use referral code:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to use referral code' },
      { status: 500 }
    )
  }
}
