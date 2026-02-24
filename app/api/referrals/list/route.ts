export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getUserReferrals } from '@/lib/executeos/distribution-engine'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const referrals = await getUserReferrals(user.id)

    return NextResponse.json({ referrals })
  } catch (error: any) {
    console.error('Failed to get referrals:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to get referrals' },
      { status: 500 }
    )
  }
}
