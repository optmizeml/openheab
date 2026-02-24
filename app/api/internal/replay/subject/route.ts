/**
 * ExecutionOS v2.3 — Admin-only replay. Recompute derived views for a subject.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { recomputeSubjectState } from '@/lib/replay/recompute-subject'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const subject_hash = (body as { subject_hash?: string }).subject_hash
    if (!subject_hash || typeof subject_hash !== 'string') {
      return NextResponse.json({ error: 'Missing subject_hash' }, { status: 400 })
    }

    const supabase = createServiceClient()
    const state = await recomputeSubjectState(supabase, subject_hash)
    return NextResponse.json(state, { status: 200 })
  } catch (e) {
    console.error('[Replay Subject] Failed:', e)
    return NextResponse.json({ error: 'Replay failed' }, { status: 500 })
  }
}
