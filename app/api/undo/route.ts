export const dynamic = 'force-dynamic'
/**
 * Undo Action API
 * PHASE 6: Retention Loop + Notifications
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { undoAction } from '@/lib/executeos/retention-loop-prod'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { undoableId } = await request.json()

    if (!undoableId) {
      return NextResponse.json({ error: 'undoableId required' }, { status: 400 })
    }

    const result = await undoAction(user.id, undoableId)

    if (!result.success) {
      return NextResponse.json({ error: result.message }, { status: 400 })
    }

    return NextResponse.json({ success: true, message: result.message })
  } catch (error: any) {
    console.error('Failed to undo action:', error)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}
