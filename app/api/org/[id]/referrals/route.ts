/**
 * V13 — Org referral stats. No PII.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import {
  ensureReferralCodeRegistered,
  getReferralStats,
  getReferralLink,
} from '@/lib/v13/referral-engine'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { id: organizationId } = await params
    const { data: member } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', user.id)
      .eq('organization_id', organizationId)
      .maybeSingle()

    if (!member) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    await ensureReferralCodeRegistered(organizationId)
    const stats = await getReferralStats(organizationId)
    const baseUrl = request.nextUrl.origin
    const referral_link = getReferralLink(organizationId, baseUrl)

    return NextResponse.json({
      total_referrals: stats.total_referrals,
      activated_referrals: stats.activated_referrals,
      referral_link,
    })
  } catch (e) {
    console.error('[ReferralsAPI]', e)
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}
