/**
 * V13.8 — Cron: update pack trending daily + rotate auto featured.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { updatePackTrendingForDay, getTopEligibleTrendingPackCodes } from '@/lib/v13_8/pack-trending'
import { sanitizeResponse, assertNoLeak } from '@/lib/v12_3/data-integrity'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const supabase = await createClient()
    const service = createServiceClient()

    const today = new Date()
    const yesterday = new Date(today)
    yesterday.setDate(yesterday.getDate() - 1)

    await updatePackTrendingForDay(supabase, today)
    await updatePackTrendingForDay(supabase, yesterday)

    const codes = await getTopEligibleTrendingPackCodes(supabase, 6)
    await service.from('pack_featured').delete().eq('reason', 'auto')
    for (let i = 0; i < codes.length; i++) {
      await service.from('pack_featured').upsert(
        {
          pack_code: codes[i],
          featured_rank: i + 1,
          reason: 'auto',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'pack_code' }
      )
    }

    const out = sanitizeResponse({ ok: true, updated_days: 2, featured: codes.length })
    assertNoLeak(out)
    return NextResponse.json(out)
  } catch (e) {
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}
