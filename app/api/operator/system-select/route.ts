/**
 * V12.1 — System Selection Endpoint
 * Handles system selection and re-runs execution
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { executeCommandV11 } from '@/lib/operator/v11-command-pipeline'
import { verifyCSRFTokenV8 } from '@/lib/security/v8-global-lock'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // CSRF check
    const csrfCheck = await verifyCSRFTokenV8(request)
    if (!csrfCheck.valid) {
      return NextResponse.json({ error: csrfCheck.error || 'CSRF validation failed' }, { status: 403 })
    }

    const body = await request.json().catch(() => ({})) as {
      commandId?: string
      selectedSystemId?: string
    }

    if (!body.commandId || !body.selectedSystemId) {
      return NextResponse.json({ error: 'commandId and selectedSystemId required' }, { status: 400 })
    }

    const service = createServiceClient()

    // Get organization
    const { data: member } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle()

    const organizationId = (member as { organization_id?: string } | null)?.organization_id
    if (!organizationId) {
      return NextResponse.json({ error: 'No organization' }, { status: 403 })
    }

    // Get command request
    const { data: commandRequest } = await service
      .from('command_requests')
      .select('id, raw_text, organization_id, user_id')
      .eq('id', body.commandId)
      .eq('organization_id', organizationId)
      .maybeSingle()

    if (!commandRequest) {
      return NextResponse.json({ error: 'Command not found' }, { status: 404 })
    }

    // Get selected system connection
    const { data: connection } = await service
      .from('org_connections')
      .select('id, provider, organization_id')
      .eq('id', body.selectedSystemId)
      .eq('organization_id', organizationId)
      .eq('status', 'active')
      .maybeSingle()

    if (!connection) {
      return NextResponse.json({ error: 'System not found or inactive' }, { status: 404 })
    }

    // Get org profile type
    const { data: org } = await service
      .from('organizations')
      .select('profile_type')
      .eq('id', organizationId)
      .maybeSingle()

    const profileType = (org?.profile_type === 'pro' || org?.profile_type === 'enterprise') ? 'pro' : 'free'

    // Re-run execution with selected system
    const commandText = (commandRequest as { raw_text?: string }).raw_text || ''
    const result = await executeCommandV11(service, {
      text: commandText,
      orgId: organizationId,
      profileType: profileType as 'free' | 'pro' | 'enterprise',
      userId: user.id,
      commandId: body.commandId,
      connectionId: body.selectedSystemId,
    })

    // Track system selection
    try {
      await service
        .from('growth_events')
        .insert({
          org_id_hash: organizationId.slice(0, 16),
          event_type: 'system_selection_completed',
          created_at: new Date().toISOString(),
        })
    } catch {
      // best-effort
    }

    // Return minimal response (never plan.steps or payload)
    return NextResponse.json({
      status: result.status,
      approval_id: result.approval_id,
      reference: result.reference,
      message: result.message,
      cta_url: result.cta_url,
      cta_text: result.cta_text,
    })
  } catch (e) {
    console.error('[SystemSelect]', e)
    return NextResponse.json({ error: 'Failed to select system' }, { status: 500 })
  }
}
