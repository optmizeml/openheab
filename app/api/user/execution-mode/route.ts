/**
 * Execution mode preference: Assist me | Execute for me. Persisted per user in user_preferences.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export type ExecutionMode = 'assist' | 'execute'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { data: prefs } = await supabase
      .from('user_preferences')
      .select('execution_mode')
      .eq('user_id', user.id)
      .maybeSingle()

    const mode = (prefs?.execution_mode as ExecutionMode) || 'execute'
    return NextResponse.json({ execution_mode: mode })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Failed to get execution mode' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await request.json()
    const mode = body?.execution_mode as ExecutionMode | undefined
    if (mode !== 'assist' && mode !== 'execute') {
      return NextResponse.json({ error: 'execution_mode must be "assist" or "execute"' }, { status: 400 })
    }

    await supabase
      .from('user_preferences')
      .upsert({
        user_id: user.id,
        execution_mode: mode,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' })

    return NextResponse.json({ ok: true, execution_mode: mode })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Failed to set execution mode' }, { status: 500 })
  }
}
