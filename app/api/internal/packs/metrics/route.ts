/**
 * V13.7 — Internal pack metrics. Auth required. No org-level data.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { assertNoLeak, sanitizeResponse } from '@/lib/v12_3/data-integrity'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const service = createServiceClient()

    const { count: packsTotal } = await service
      .from('pack_definitions')
      .select('pack_code', { count: 'exact', head: true })

    const { count: packsListed } = await service
      .from('pack_definitions')
      .select('pack_code', { count: 'exact', head: true })
      .eq('is_listed', true)

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
    const { data: installEvents } = await service
      .from('pack_events')
      .select('id')
      .eq('event_type', 'installed')
      .gte('created_at', sevenDaysAgo)
    const pack_installs_7d = (installEvents ?? []).length

    const { data: shareEvents } = await service
      .from('pack_events')
      .select('id')
      .eq('event_type', 'copied')
      .gte('created_at', sevenDaysAgo)
    const pack_shares_7d = (shareEvents ?? []).length

    const { data: byCategory } = await service
      .from('pack_definitions')
      .select('category')
      .eq('is_listed', true)
    const counts: Record<string, number> = {}
    for (const row of (byCategory ?? []) as Array<{ category: string }>) {
      counts[row.category] = (counts[row.category] ?? 0) + 1
    }
    const top_pack_categories = Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([category, count]) => ({ category, count }))

    const payload = sanitizeResponse({
      packs_total: packsTotal ?? 0,
      packs_listed: packsListed ?? 0,
      pack_installs_7d,
      pack_shares_7d,
      top_pack_categories,
    })
    assertNoLeak(payload)
    return NextResponse.json(payload)
  } catch {
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}
