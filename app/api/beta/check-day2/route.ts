export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { checkDay2Return } from '@/lib/executeos/beta-telemetry'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * Check and record day-2 return for telemetry
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    await checkDay2Return(user.id)
    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('Failed to check day-2 return:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
