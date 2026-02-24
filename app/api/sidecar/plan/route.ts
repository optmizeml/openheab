/**
 * SIDECAR — Plan (internal, device token auth)
 * Given subjectType + fingerprint, returns current OperationalState and optionally BrowserActionPlan.
 */

import { NextRequest, NextResponse } from 'next/server'
import { verifyDeviceToken } from '@/lib/sidecar/device-token'
import { buildOperationalState } from '@/lib/standard/state-primitive'
import type { SidecarPlanResponse } from '@/lib/sidecar/types'
import { createClient } from '@/lib/supabase/server'
import { getScopesForDevice, isPlaneAllowedByScopes } from '@/lib/execution/scopes'

import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export const dynamic = 'force-dynamic'

function getBearerToken(request: NextRequest): string | null {
  const auth = request.headers.get('authorization')
  if (!auth?.startsWith('Bearer ')) return null
  return auth.slice(7).trim()
}

export async function POST(request: NextRequest) {
  try {
    const token = getBearerToken(request)
    if (!token) {
      return NextResponse.json({ error: 'Missing or invalid Authorization' }, { status: 401 })
    }

    let payload = verifyDeviceToken(token)
    if (!payload) {
      return NextResponse.json({ error: 'Invalid or expired device token' }, { status: 401 })
    }
    const supabase = await createClient()
    const { data: device } = await supabase
      .from('sidecar_device_registrations')
      .select('last_token_issued_at, revoked_at')
      .eq('organization_id', payload.orgId)
      .eq('device_id', payload.deviceId)
      .maybeSingle()
    const dev = device as { last_token_issued_at?: string; revoked_at?: string } | null
    if (dev?.revoked_at) {
      return NextResponse.json({ error: 'Device was revoked' }, { status: 401 })
    }
    const lastIssued = dev?.last_token_issued_at
    if (lastIssued) {
      payload = verifyDeviceToken(token, { lastTokenIssuedAt: lastIssued })
      if (!payload) {
        return NextResponse.json({ error: 'Device access was refreshed; use refresh endpoint' }, { status: 401 })
      }
    }

    const body = await request.json().catch(() => ({}))
    const subjectType = (body.subjectType ?? body.subject_type) as string
    const fingerprint = (body.fingerprint ?? body.subject_fingerprint) as string
    const tabContext = (body.tab_context ?? body.tabContext) as string | undefined

    if (!subjectType || !fingerprint) {
      return NextResponse.json(
        { error: 'subjectType and fingerprint required' },
        { status: 400 }
      )
    }

    const state = await buildOperationalState({
      organizationId: payload.orgId,
      subjectType,
      subjectFingerprint: fingerprint,
    })

    const deviceScopes = await getScopesForDevice(supabase, payload.orgId, payload.deviceId, false)
    const sidecarAllowed = isPlaneAllowedByScopes('sidecar', deviceScopes)

    const response: SidecarPlanResponse = {
      state: state ?? {
        subject: { type: subjectType, fingerprint },
        state: 'unknown',
        finality: 'soft',
        assumed: false,
        reliance: 'advisory',
        authority_stage: 'advisory',
        effective_at: new Date().toISOString(),
        proof: {},
        canonical: false,
        truth_source: 'synthetic',
      },
    }
    const res = response as SidecarPlanResponse & { tab_context?: unknown; manualLoginRequired?: boolean; reason?: string }
    if (tabContext !== undefined) {
      res.tab_context = tabContext
    }
    if (!sidecarAllowed) {
      res.manualLoginRequired = false
      res.reason = 'missing_scope_binding'
    }

    const { data: pendingPlan } = await supabase
      .from('sidecar_plan_requests')
      .select('id, plan_json, execution_event_id')
      .eq('organization_id', payload.orgId)
      .eq('device_id', payload.deviceId)
      .eq('subject_type', subjectType)
      .eq('subject_fingerprint', fingerprint)
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    const planJson = pendingPlan?.plan_json as Record<string, unknown> | null
    if (sidecarAllowed && pendingPlan?.id && planJson && tabContext !== undefined && planJson.expectedTabContext === undefined) {
      await supabase
        .from('sidecar_plan_requests')
        .update({
          plan_json: { ...planJson, expectedTabContext: tabContext },
          updated_at: new Date().toISOString(),
        })
        .eq('id', pendingPlan.id)
    }
    const expectedTabContext = planJson?.expectedTabContext as string | undefined
    const wrongPage = tabContext !== undefined && expectedTabContext !== undefined && tabContext !== expectedTabContext
    if (wrongPage) {
      res.manualLoginRequired = true
      res.reason = 'wrong_page'
    }
    if (sidecarAllowed && !wrongPage && pendingPlan?.plan_json && typeof pendingPlan.plan_json === 'object') {
      response.plan = pendingPlan.plan_json as SidecarPlanResponse['plan']
      if (pendingPlan.execution_event_id) {
        response.plan!.executionEventId = pendingPlan.execution_event_id as string
      }
    }

    return NextResponse.json(response)
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Internal error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
