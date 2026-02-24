export const dynamic = 'force-dynamic'
/**
 * Daily Summary API
 * PHASE 6: Retention Loop + Notifications
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { generateDailySummary, sendDailySummaryNotification } from '@/lib/executeos/retention-loop-prod'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const searchParams = request.nextUrl.searchParams
    const date = searchParams.get('date') || undefined

    const summary = await generateDailySummary(user.id, date)

    return NextResponse.json({ summary })
  } catch (error: any) {
    console.error('Failed to get daily summary:', error)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { date } = await request.json()

    await sendDailySummaryNotification(user.id, date)

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('Failed to send daily summary:', error)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}
