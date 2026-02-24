/**
 * V13.5 — One-tap install routine from template. INTERNAL_UI. No plan/steps in response.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { requireOrgMembership } from '@/lib/execution-connectors/auth-helpers'
import { installTemplateForOrg } from '@/lib/v13_5/install-template'
import { sanitizeResponse } from '@/lib/v12_3/data-integrity'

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
    const body = (await request.json().catch(() => ({}))) as { template_code?: string }
    const templateCode = typeof body.template_code === 'string' ? body.template_code.trim() : ''
    if (!templateCode || !/^[a-zA-Z0-9]{6,16}$/.test(templateCode)) {
      return NextResponse.json({ error: 'Invalid template code' }, { status: 400 })
    }

    const result = await installTemplateForOrg(supabase, organizationId, templateCode)

    if (result.status === 'not_found') {
      return NextResponse.json({ error: 'Template not found' }, { status: 404 })
    }

    if (result.status === 'connect_required') {
      const service = createServiceClient()
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString()
      await service.from('pending_template_installs').insert({
        organization_id: organizationId,
        template_code: templateCode,
        expires_at: expiresAt,
      })
      return NextResponse.json(
        sanitizeResponse({
          status: 'connect_required',
          approval_id: result.approval_id,
          cta_url: result.cta_url,
        })
      )
    }

    if (result.status === 'needs_choice') {
      return NextResponse.json(
        sanitizeResponse({
          status: 'needs_choice',
          approval_id: result.approval_id,
        })
      )
    }

    if (result.status === 'routine_created') {
      return NextResponse.json(
        sanitizeResponse({
          status: 'routine_created',
          routine_id: result.routine_id,
        })
      )
    }
    return NextResponse.json(
      sanitizeResponse({
        status: 'awaiting_approval',
        routine_id: result.routine_id,
        approval_id: result.approval_id,
      })
    )
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Install failed'
    if (message.includes('Unauthorized') || message.includes('Not authorized')) {
      return NextResponse.json({ error: message }, { status: 403 })
    }
    return NextResponse.json({ error: 'Install failed' }, { status: 500 })
  }
}
