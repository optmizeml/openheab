export const dynamic = 'force-dynamic'
/**
 * Memory Preference API
 * 
 * PHASE C3: Update or delete user preferences
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { recordPreference } from '@/lib/executeos/execution-memory'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { key, value, goalType = 'CUSTOM_EXECUTION', action = 'update' } = await request.json()

    if (!key) {
      return NextResponse.json({ error: 'Key is required' }, { status: 400 })
    }

    if (action === 'delete') {
      // Delete preference by setting to null
      await recordPreference(user.id, goalType, {
        key,
        value: null,
      })
      
      return NextResponse.json({ ok: true, message: 'Preference deleted' })
    }

    if (action === 'update') {
      if (value === undefined || value === null) {
        return NextResponse.json({ error: 'Value is required for update' }, { status: 400 })
      }

      await recordPreference(user.id, goalType, {
        key,
        value,
      })

      return NextResponse.json({ ok: true, message: 'Preference updated' })
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (error: any) {
    console.error('Failed to update preference:', error)
    return NextResponse.json({ error: error.message || 'Failed to update preference' }, { status: 500 })
  }
}
