export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { saveHandledSummary } from '@/lib/executeos/handled-summaries'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * POST /api/responsibility/summary
 * Persist short summary for a handled responsibility (continuity phrasing only).
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  try {
    const body = await request.json()
    const { goalId, runId, summaryShort } = body as { goalId?: string; runId?: string; summaryShort?: string }
    if (!summaryShort || typeof summaryShort !== 'string') {
      return NextResponse.json({ error: 'summaryShort required' }, { status: 400 })
    }
    await saveHandledSummary(userId, goalId ?? null, runId ?? null, summaryShort)
    return NextResponse.json({ ok: true })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed to save summary'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
