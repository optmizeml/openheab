/**
 * V13.1 — Onboarding funnel events. No PII. Server derives org from session.
 * V13.5: connect_completed triggers pending template install auto-resume.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { recordGrowthEvent } from '@/lib/metrics/growth-metrics'
import { installTemplateForOrg } from '@/lib/v13_5/install-template'
import { installPackForOrg } from '@/lib/v13_7/pack-install'

const ALLOWED: string[] = [
  'onboarding_viewed',
  'suggestion_clicked',
  'connect_prompt_shown',
  'connect_completed',
  'command_auto_resumed',
  'first_success_banner_shown',
  'proof_modal_opened',
  'proof_shared',
  'referral_link_generated',
  'template_install_started', // V13.6
  'template_directory_viewed', // V13.6
  'template_directory_install_clicked', // V13.6
  'pack_directory_viewed', // V13.7
  'pack_directory_install_clicked', // V13.7
  'pack_featured_clicked', // V13.8
  'pack_trending_clicked', // V13.8
  'pack_search_clicked', // V13.8
]

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const body = (await request.json().catch(() => ({}))) as { eventType?: string }
    const eventType = body.eventType
    if (!eventType || !ALLOWED.includes(eventType)) {
      return NextResponse.json({ error: 'Invalid event type' }, { status: 400 })
    }

    const { data: member } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle()

    const orgId = (member as { organization_id?: string } | null)?.organization_id
    if (!orgId) return NextResponse.json({ error: 'No org' }, { status: 403 })

    await recordGrowthEvent(supabase, orgId, eventType as Parameters<typeof recordGrowthEvent>[2])

    if (eventType === 'connect_completed') {
      const now = new Date().toISOString()
      const { data: pending } = await supabase
        .from('pending_template_installs')
        .select('id, template_code')
        .eq('organization_id', orgId)
        .gt('expires_at', now)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      const row = pending as { id: string; template_code: string } | null
      if (row?.template_code) {
        const result = await installTemplateForOrg(supabase, orgId, row.template_code)
        if (result.status === 'awaiting_approval' || result.status === 'needs_choice') {
          await supabase.from('pending_template_installs').delete().eq('id', row.id)
          const service = createServiceClient()
          await recordGrowthEvent(service, orgId, 'template_install_auto_resumed').catch(() => {})
        }
      }
      const service = createServiceClient()
      const now2 = new Date().toISOString()
      const { data: pendingPack } = await supabase
        .from('pending_pack_installs')
        .select('id, pack_code')
        .eq('organization_id', orgId)
        .gt('expires_at', now2)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      const packRow = pendingPack as { id: string; pack_code: string } | null
      if (packRow?.pack_code) {
        const packResult = await installPackForOrg(supabase, orgId, packRow.pack_code)
        if (packResult.status === 'awaiting_approval' || packResult.status === 'needs_choice') {
          await supabase.from('pending_pack_installs').delete().eq('id', packRow.id)
          await recordGrowthEvent(service, orgId, 'pack_install_auto_resumed').catch(() => {})
        }
      }
    }

    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}
