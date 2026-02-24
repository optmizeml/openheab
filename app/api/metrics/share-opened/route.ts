/**
 * V5.2 — Track share modal opened. No PII.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { recordGrowthEvent } from '@/lib/metrics/growth-metrics'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ ok: true })

    const { data: member } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle()
    const orgId = (member as { organization_id?: string } | null)?.organization_id
    if (!orgId) return NextResponse.json({ ok: true })

    const service = createServiceClient()
    // Track share_link_copied (modal opened implies intent to share)
    await recordGrowthEvent(service, orgId, 'share_link_copied').catch(() => {})
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ ok: true })
  }
}
