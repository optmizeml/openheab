/**
 * SIDECAR — Create subject binding (device token auth).
 * DNEL: Stores binding for autopilot routing preference.
 */

import { NextRequest, NextResponse } from 'next/server'
import { verifyDeviceToken } from '@/lib/sidecar/device-token'
import { createClient } from '@/lib/supabase/server'
import { createSubjectBinding } from '@/lib/bindings/registry'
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

    const payload = verifyDeviceToken(token)
    if (!payload) {
      return NextResponse.json({ error: 'Invalid or expired device token' }, { status: 401 })
    }

    const supabase = await createClient()
    const { data: device } = await supabase
      .from('sidecar_device_registrations')
      .select('device_id, revoked_at')
      .eq('organization_id', payload.orgId)
      .eq('device_id', payload.deviceId)
      .maybeSingle()

    if (!device || (device as { revoked_at?: string }).revoked_at) {
      return NextResponse.json({ error: 'Device not found or revoked' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({}))
    const subjectType = (body.subject_type ?? body.subjectType) as string
    const subjectFingerprint = (body.subject_fingerprint ?? body.subjectFingerprint) as string
    const tabContextHash = (body.tab_context_hash ?? body.tabContextHash) as string | null | undefined
    const providerHint = (body.provider_hint ?? body.providerHint) as
      | 'slack'
      | 'jira'
      | 'zendesk'
      | 'salesforce'
      | 'okta'
      | 'google'
      | 'stripe'
      | 'microsoft'
      | 'web'
      | null
      | undefined

    if (!subjectType || !subjectFingerprint) {
      return NextResponse.json({ error: 'subject_type and subject_fingerprint required' }, { status: 400 })
    }

    await createSubjectBinding(supabase, {
      organizationId: payload.orgId,
      deviceId: payload.deviceId,
      connectionId: null,
      subjectType,
      subjectFingerprint,
      providerHint: providerHint ?? null,
      tabContextHash: tabContextHash ?? null,
    })

    return NextResponse.json({ ok: true })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Internal error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
