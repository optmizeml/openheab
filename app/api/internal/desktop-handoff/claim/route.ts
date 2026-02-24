/**
 * ExecutionOS v2.5 — Claim desktop handoff by code. Returns subject + intent for rehydration.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const
export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({})) as { code?: string }
    const code = (body.code ?? '').trim().toUpperCase()
    if (!code) {
      return NextResponse.json({ error: 'code required' }, { status: 400 })
    }

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const service = createServiceClient()
    const { data: row, error } = await service
      .from('desktop_handoff_sessions')
      .select('user_id, subject_type, subject_fingerprint, intended_action, expires_at')
      .eq('code', code)
      .maybeSingle()

    if (error || !row) {
      return NextResponse.json({ error: 'Invalid or expired code', claimed: false }, { status: 400 })
    }
    if (new Date((row as { expires_at: string }).expires_at) < new Date()) {
      return NextResponse.json({ error: 'Code expired', claimed: false }, { status: 410 })
    }
    if ((row as { user_id: string }).user_id !== user.id) {
      return NextResponse.json({ error: 'Code not for this account', claimed: false }, { status: 403 })
    }

    await service.from('desktop_handoff_sessions').delete().eq('code', code)

    return NextResponse.json({
      claimed: true,
      subject_type: (row as { subject_type?: string }).subject_type ?? null,
      subject_fingerprint: (row as { subject_fingerprint?: string }).subject_fingerprint ?? null,
      intended_action: (row as { intended_action?: string }).intended_action ?? null,
    })
  } catch (e) {
    console.error('[DesktopHandoff Claim]', e)
    return NextResponse.json({ error: 'Claim failed', claimed: false }, { status: 500 })
  }
}
