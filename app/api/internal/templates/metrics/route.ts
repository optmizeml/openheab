/**
 * V13.6 — Internal template metrics. Auth required. No org-level data.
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

    const { count: templatesTotal } = await service
      .from('routine_templates')
      .select('id', { count: 'exact', head: true })

    const { count: templatesListed } = await service
      .from('routine_templates')
      .select('id', { count: 'exact', head: true })
      .eq('is_listed', true)

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
    const { data: installEvents } = await service
      .from('routine_template_events')
      .select('id')
      .eq('event_type', 'installed')
      .gte('created_at', sevenDaysAgo)
    const installs7d = (installEvents ?? []).length

    const { data: shareEvents } = await service
      .from('routine_template_events')
      .select('id')
      .eq('event_type', 'copied')
      .gte('created_at', sevenDaysAgo)
    const shares7d = (shareEvents ?? []).length

    const { data: byCategory } = await service
      .from('routine_templates')
      .select('category')
      .eq('is_listed', true)
    const counts: Record<string, number> = {}
    for (const row of (byCategory ?? []) as Array<{ category: string }>) {
      counts[row.category] = (counts[row.category] ?? 0) + 1
    }
    const top_categories = Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([category, count]) => ({ category, count }))

    const { data: qualityRows } = await service
      .from('routine_templates')
      .select('quality_score')
      .eq('is_listed', true)
    const scores = (qualityRows ?? []) as Array<{ quality_score: number }>
    const avg_quality_score =
      scores.length > 0
        ? Math.round(
            scores.reduce((s, r) => s + r.quality_score, 0) / scores.length
          )
        : 0

    const payload = sanitizeResponse({
      templates_total: templatesTotal ?? 0,
      templates_listed: templatesListed ?? 0,
      installs_7d: installs7d,
      shares_7d: shares7d,
      top_categories,
      avg_quality_score,
    })
    assertNoLeak(payload)
    return NextResponse.json(payload)
  } catch (e) {
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}
