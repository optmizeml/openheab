/**
 * ExecutionOS v2.5 — Generate short-lived resume token. INTERNAL. No org in payload.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { signResumeToken, buildResumeUrl } from '@/lib/resume/resume-token'
import { computeSubjectHash } from '@/lib/coordination/subject-hash'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const
export const dynamic = 'force-dynamic'

const TTL_SEC = 300 // 5 min

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    const authHeader = request.headers.get('authorization')
    const secret = process.env.CRON_SECRET || process.env.RESUME_TOKEN_SECRET
    const isInternal = secret && authHeader === `Bearer ${secret}`

    if (!user && !isInternal) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({})) as {
      task_id?: string | null
      execution_event_id?: string | null
      subject_type?: string
      subject_fingerprint?: string
      intended_action?: string
    }
    const subject_type = body.subject_type ?? 'web_tab'
    const subject_fingerprint = body.subject_fingerprint ?? ''
    const intended_action = body.intended_action ?? 'all_safe'
    const task_id = body.task_id ?? null
    const execution_event_id = body.execution_event_id ?? null

    if (!subject_fingerprint) {
      return NextResponse.json({ error: 'subject_fingerprint required' }, { status: 400 })
    }

    const subject_hash = computeSubjectHash(subject_type, subject_fingerprint)
    const token = signResumeToken({
      task_id,
      execution_event_id,
      subject_hash,
      subject_type,
      subject_fingerprint,
      intended_action,
    })
    const resume_url = buildResumeUrl(token, task_id, execution_event_id)

    return NextResponse.json({
      resume_token: token,
      resume_url,
      expires_in: TTL_SEC,
    })
  } catch (e) {
    console.error('[ResumeToken]', e)
    return NextResponse.json({ error: 'Failed to generate token' }, { status: 500 })
  }
}
