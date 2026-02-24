/**
 * V13.6 — Once per day: update routine_templates.quality_score from events (last 30 days).
 */

import { NextRequest, NextResponse } from 'next/server'
import { updateQualityScoresForAllTemplates } from '@/lib/v13_6/template-quality'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const updated = await updateQualityScoresForAllTemplates()
  return NextResponse.json({ ok: true, updated })
}
