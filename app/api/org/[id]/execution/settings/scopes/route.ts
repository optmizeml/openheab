/**
 * MASS LAUNCH — Update execution scopes (INTERNAL_UI).
 * POST body: { target: 'connection'|'device', id, scopesPatch: { allowed_action_keys?: string[], allowed_planes?: string[] } }
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireOrgMembership, errorResponse } from '@/lib/execution-connectors/auth-helpers'
import { recordFeedEvent } from '@/lib/execution/feed-writer'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: organizationId } = await params
    await requireOrgMembership(organizationId)
    const supabase = await createClient()

    const body = await request.json().catch(() => ({}))
    const target = (body.target ?? 'connection') as 'connection' | 'device'
    const targetId = (body.id ?? '') as string
    const scopesPatch = (body.scopesPatch ?? {}) as { allowed_action_keys?: string[]; allowed_planes?: string[] }

    if (!targetId) {
      return NextResponse.json({ error: 'id required' }, { status: 400 })
    }

    if (target === 'connection') {
      const { data: existing } = await supabase
        .from('execution_scopes_connections')
        .select('scopes_json')
        .eq('connection_id', targetId)
        .maybeSingle()
      const current = (existing?.scopes_json ?? {}) as { allowed_action_keys?: string[]; allowed_planes?: string[] }
      const updated = {
        ...current,
        ...(scopesPatch.allowed_action_keys !== undefined ? { allowed_action_keys: scopesPatch.allowed_action_keys } : {}),
        ...(scopesPatch.allowed_planes !== undefined ? { allowed_planes: scopesPatch.allowed_planes } : {}),
      }
      await supabase
        .from('execution_scopes_connections')
        .upsert(
          {
            connection_id: targetId,
            scopes_json: updated,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'connection_id' }
        )
    } else if (target === 'device') {
      const { data: existing } = await supabase
        .from('execution_scopes_devices')
        .select('scopes_json')
        .eq('organization_id', organizationId)
        .eq('device_id', targetId)
        .maybeSingle()
      const current = (existing?.scopes_json ?? {}) as { allowed_action_keys?: string[]; allowed_planes?: string[] }
      const updated = {
        ...current,
        ...(scopesPatch.allowed_action_keys !== undefined ? { allowed_action_keys: scopesPatch.allowed_action_keys } : {}),
        ...(scopesPatch.allowed_planes !== undefined ? { allowed_planes: scopesPatch.allowed_planes } : {}),
      }
      await supabase
        .from('execution_scopes_devices')
        .upsert(
          {
            organization_id: organizationId,
            device_id: targetId,
            scopes_json: updated,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'organization_id,device_id' }
        )
    } else {
      return NextResponse.json({ error: 'target must be connection or device' }, { status: 400 })
    }

    await recordFeedEvent(supabase, {
      organizationId,
      sourceType: 'runtime',
      humanSummary: `Execution scopes updated for ${target}`,
      status: 'info',
    }).catch(() => {})

    return NextResponse.json({ ok: true })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Error'
    if (message.includes('Unauthorized') || message.includes('Not authorized')) {
      return errorResponse(message, 401)
    }
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
