/**
 * ExecutionOS v2.4 — Register drift alert webhook for org. Enterprise.
 * POST body: { webhook_url: string }. Auth + org membership required.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'

export const dynamic = 'force-dynamic'

function isValidUrl(s: string): boolean {
  try {
    const u = new URL(s)
    return u.protocol === 'https:' || u.protocol === 'http:'
  } catch {
    return false
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id: organizationId } = await params
    const { data: member } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('organization_id', organizationId)
      .eq('user_id', user.id)
      .maybeSingle()
    if (!member) {
      return NextResponse.json({ error: 'Organization not found or access denied' }, { status: 403 })
    }

    const service = createServiceClient()
    const { getOrganizationFeatures } = await import('@/lib/monetization/feature-flags')
    const features = await getOrganizationFeatures(service, organizationId)
    if (!features.drift_alerts) {
      return NextResponse.json({ error: 'Drift alerts not enabled for this organization' }, { status: 403 })
    }

    const body = await request.json().catch(() => ({})) as { webhook_url?: string }
    const webhook_url = typeof body.webhook_url === 'string' ? body.webhook_url.trim() : ''
    if (!webhook_url || !isValidUrl(webhook_url)) {
      return NextResponse.json({ error: 'Valid webhook_url required' }, { status: 400 })
    }

    const { error } = await service
      .from('org_drift_webhooks')
      .upsert(
        { organization_id: organizationId, webhook_url, updated_at: new Date().toISOString() },
        { onConflict: 'organization_id' }
      )
    if (error) {
      return NextResponse.json({ error: 'Failed to save webhook' }, { status: 500 })
    }
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}
