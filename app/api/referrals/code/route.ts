export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { generateReferralCode } from '@/lib/executeos/distribution-engine'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const referral = await generateReferralCode(user.id)

    return NextResponse.json({
      referralCode: referral.referralCode,
      referralLink: `${request.nextUrl.origin}/onboarding/simple?ref=${referral.referralCode}`,
    })
  } catch (error: any) {
    console.error('Failed to get referral code:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to get referral code' },
      { status: 500 }
    )
  }
}
