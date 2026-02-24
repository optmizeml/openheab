/**
 * V13.8 — Internal pack funnel metrics. Auth required. No org-level breakdown.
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
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()

    const { data: dirViews } = await service
      .from('growth_events')
      .select('id')
      .eq('event_type', 'pack_directory_viewed')
      .gte('created_at', sevenDaysAgo)
    const directory_views_7d = (dirViews ?? []).length

    const { data: packViews } = await service
      .from('pack_events')
      .select('id')
      .eq('event_type', 'viewed')
      .gte('created_at', sevenDaysAgo)
    const pack_page_views_7d = (packViews ?? []).length

    const { data: started } = await service
      .from('growth_events')
      .select('id')
      .eq('event_type', 'pack_install_started')
      .gte('created_at', sevenDaysAgo)
    const install_started_7d = (started ?? []).length

    const { data: connectReq } = await service
      .from('growth_events')
      .select('id')
      .eq('event_type', 'pack_install_connect_required')
      .gte('created_at', sevenDaysAgo)
    const install_connect_required_7d = (connectReq ?? []).length

    const { data: needsChoice } = await service
      .from('growth_events')
      .select('id')
      .eq('event_type', 'pack_install_needs_choice')
      .gte('created_at', sevenDaysAgo)
    const install_needs_choice_7d = (needsChoice ?? []).length

    const { data: awaiting } = await service
      .from('growth_events')
      .select('id')
      .eq('event_type', 'pack_install_succeeded')
      .gte('created_at', sevenDaysAgo)
    const install_awaiting_approval_7d = (awaiting ?? []).length

    const { data: installed } = await service
      .from('pack_events')
      .select('pack_code')
      .eq('event_type', 'installed')
      .gte('created_at', sevenDaysAgo)
    const installs_completed_7d = (installed ?? []).length

    const byPack = new Map<string, number>()
    for (const row of (installed ?? []) as Array<{ pack_code: string }>) {
      byPack.set(row.pack_code, (byPack.get(row.pack_code) ?? 0) + 1)
    }
    const top_packs_by_installs_7d = [...byPack.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([pack_code, installs_7d]) => ({ pack_code, installs_7d }))

    const payload = sanitizeResponse({
      directory_views_7d,
      pack_page_views_7d,
      install_started_7d,
      install_connect_required_7d: install_connect_required_7d,
      install_needs_choice_7d,
      install_awaiting_approval_7d,
      installs_completed_7d,
      top_packs_by_installs_7d,
    })
    assertNoLeak(payload)
    return NextResponse.json(payload)
  } catch {
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}
