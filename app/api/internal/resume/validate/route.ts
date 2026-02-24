/**
 * ExecutionOS v2.5 — Validate resume token and return rehydration payload. INTERNAL. Gates still enforced on run.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { verifyDeviceToken } from '@/lib/sidecar/device-token'
import { verifyResumeToken } from '@/lib/resume/resume-token'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const
export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({})) as { resume_token?: string; token?: string }
    const token = body.resume_token ?? body.token ?? ''
    if (!token) {
      return NextResponse.json({ error: 'resume_token required' }, { status: 400 })
    }

    const payload = verifyResumeToken(token)
    if (!payload) {
      return NextResponse.json({ error: 'Invalid or expired token', valid: false }, { status: 400 })
    }

    const auth = request.headers.get('authorization')
    const bearer = auth?.startsWith('Bearer ') ? auth.slice(7).trim() : null
    if (bearer) {
      const devicePayload = verifyDeviceToken(bearer)
      if (!devicePayload) {
        return NextResponse.json({ error: 'Invalid device token', valid: false }, { status: 401 })
      }
    } else {
      const supabase = await createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        return NextResponse.json({ error: 'Unauthorized', valid: false }, { status: 401 })
      }
    }

    return NextResponse.json({
      valid: true,
      subject_type: payload.subject_type,
      subject_fingerprint: payload.subject_fingerprint,
      intended_action: payload.intended_action,
      task_id: payload.task_id ?? null,
      execution_event_id: payload.execution_event_id ?? null,
    })
  } catch (e) {
    console.error('[Resume Validate]', e)
    return NextResponse.json({ error: 'Validation failed', valid: false }, { status: 500 })
  }
}
