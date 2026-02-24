/**
 * V14 — Assist Mode: request an action (creates approval or submits via safeExecute path)
 * Auth: Bearer device token. Never executes directly; server decides via router + safeExecute.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { verifyDeviceToken } from '@/lib/sidecar/device-token'
import { sanitizeResponse, assertNoLeak } from '@/lib/v12_3/data-integrity'
import { checkAssistRateLimit } from '@/lib/assist/rate-limit'
import { createApprovalRequest } from '@/lib/operator/approvals'
import { computeSubjectHash } from '@/lib/coordination/subject-hash'
import { recordGrowthEvent } from '@/lib/metrics/growth-metrics'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const
export const dynamic = 'force-dynamic'

const ASSIST_GLOBAL_KILL = process.env.ASSIST_GLOBAL_KILL_SWITCH === 'true'

function getBearerToken(req: NextRequest): string | null {
  const auth = req.headers.get('authorization')
  if (!auth?.startsWith('Bearer ')) return null
  return auth.slice(7).trim() || null
}

export async function POST(request: NextRequest) {
  if (ASSIST_GLOBAL_KILL) {
    return NextResponse.json(
      sanitizeResponse({ error: 'Assist is paused.', error_code: 'ASSIST_DISABLED' } as Record<string, unknown>),
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    )
  }

  try {
    const token = getBearerToken(request)
    if (!token) {
      return NextResponse.json(
        sanitizeResponse({ error: 'Missing or invalid Authorization.', error_code: 'UNAUTHORIZED' } as Record<string, unknown>),
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const payload = verifyDeviceToken(token)
    if (!payload) {
      return NextResponse.json(
        sanitizeResponse({ error: 'Invalid or expired credential.', error_code: 'UNAUTHORIZED' } as Record<string, unknown>),
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const rl = await checkAssistRateLimit(request, payload.deviceId, 'action')
    if (!rl.allowed) {
      const out = sanitizeResponse({ error: 'Too many requests.', error_code: 'RATE_LIMITED' } as Record<string, unknown>)
      assertNoLeak(out)
      return NextResponse.json(out, { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds ?? 60), 'Cache-Control': 'no-store' } })
    }

    const supabase = createServiceClient()
    const { data: device } = await supabase
      .from('assist_devices')
      .select('id, is_disabled, allow_actions')
      .eq('device_id', payload.deviceId)
      .eq('org_id', payload.orgId)
      .maybeSingle()

    if (!device || (device as { is_disabled?: boolean }).is_disabled) {
      return NextResponse.json(
        sanitizeResponse({ error: 'Device not found or disabled.', error_code: 'DEVICE_DISABLED' } as Record<string, unknown>),
        { status: 403, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    if (!(device as { allow_actions?: boolean }).allow_actions) {
      const out = sanitizeResponse({
        ok: true,
        status: 'watch_only',
        message: 'Actions are off. Turn on in Assist settings to run suggestions.',
      } as Record<string, unknown>)
      assertNoLeak(out)
      return NextResponse.json(out, { status: 200, headers: { 'Cache-Control': 'no-store' } })
    }

    const body = await request.json().catch(() => ({}))
    const intent = typeof (body as { intent?: string }).intent === 'string'
      ? (body as { intent: string }).intent.slice(0, 500)
      : ''
    if (!intent) {
      return NextResponse.json(
        sanitizeResponse({ error: 'intent required', error_code: 'VALIDATION_ERROR' } as Record<string, unknown>),
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    await supabase.from('assist_events').insert({
      device_id: payload.deviceId,
      org_id_sentinel: 'org',
      event_type: 'action_request',
    })

    const commandId = `assist-${payload.deviceId}-${Date.now()}`
    const subjectHash = computeSubjectHash('command', commandId)
    const { id: approvalId } = await createApprovalRequest(supabase, {
      organization_id: payload.orgId,
      subject_type: 'command',
      subject_fingerprint: commandId,
      subject_hash: subjectHash,
      approval_type: 'clarify_command',
      requested_action_family: 'assist',
      reason_code: 'assist_suggestion',
      reason_statement: intent.slice(0, 500),
      explanation: { what: 'Assist suggested an action.', next: 'Approve in Jarvis to run.' },
    })

    try {
      await recordGrowthEvent(supabase, payload.orgId, 'approval_created')
    } catch {
      // best-effort
    }

    const out = sanitizeResponse({
      ok: true,
      status: 'approval_created',
      message: 'Needs attention. Check Jarvis for next step.',
      approval_id: approvalId,
    } as Record<string, unknown>)
    assertNoLeak(out)
    return NextResponse.json(out, { status: 200, headers: { 'Cache-Control': 'no-store' } })
  } catch {
    const out = sanitizeResponse({ error: 'Unavailable.', error_code: 'SERVER_ERROR' } as Record<string, unknown>)
    assertNoLeak(out)
    return NextResponse.json(out, { status: 500, headers: { 'Cache-Control': 'no-store' } })
  }
}
