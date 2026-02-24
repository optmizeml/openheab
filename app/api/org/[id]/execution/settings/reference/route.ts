/**
 * INTERNAL_UI — Reference distribution settings
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireOrgMembership, errorResponse } from '@/lib/execution-connectors/auth-helpers'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: organizationId } = await params
    await requireOrgMembership(organizationId)

    const supabase = await createClient()
    const { data: settings } = await supabase
      .from('org_reference_settings')
      .select('*')
      .eq('organization_id', organizationId)
      .maybeSingle()

    return NextResponse.json({
      attach_references: settings?.attach_references ?? true,
      allow_compact: settings?.allow_compact ?? true,
      allow_full: settings?.allow_full ?? false,
      allow_pre_final: settings?.allow_pre_final ?? false,
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Error'
    if (message.includes('Unauthorized') || message.includes('Not authorized')) {
      return errorResponse(message, 401)
    }
    return NextResponse.json({ error: message }, { status: 400 })
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: organizationId } = await params
    await requireOrgMembership(organizationId)

    const body = await request.json().catch(() => ({}))
    const attachReferences = body.attach_references !== undefined ? Boolean(body.attach_references) : true
    const allowCompact = body.allow_compact !== undefined ? Boolean(body.allow_compact) : true
    const allowFull = body.allow_full !== undefined ? Boolean(body.allow_full) : false
    const allowPreFinal = body.allow_pre_final !== undefined ? Boolean(body.allow_pre_final) : false

    const supabase = await createClient()
    await supabase
      .from('org_reference_settings')
      .upsert(
        {
          organization_id: organizationId,
          attach_references: attachReferences,
          allow_compact: allowCompact,
          allow_full: allowFull,
          allow_pre_final: allowPreFinal,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'organization_id' }
      )

    return NextResponse.json({ ok: true })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Error'
    if (message.includes('Unauthorized') || message.includes('Not authorized')) {
      return errorResponse(message, 401)
    }
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
