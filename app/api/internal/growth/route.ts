/**
 * V13 — Growth metrics dashboard. No org-level detail.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const service = createServiceClient()
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()

    let firstSuccess = 0
    let firstAttempted = 0
    try {
      const r1 = await service.from('growth_events').select('id', { count: 'exact', head: true }).eq('event_type', 'first_command_success').gte('created_at', sevenDaysAgo)
      firstSuccess = r1.count ?? 0
    } catch { }
    try {
      const r2 = await service.from('growth_events').select('id', { count: 'exact', head: true }).in('event_type', ['first_command_attempted', 'first_command_success']).gte('created_at', sevenDaysAgo)
      firstAttempted = r2.count ?? 0
    } catch { }
    const first_command_success_rate =
      firstAttempted > 0 ? firstSuccess / firstAttempted : 0

    let orgHashes: { org_id_hash: string }[] = []
    try {
      const r3 = await service.from('growth_events').select('org_id_hash').gte('created_at', sevenDaysAgo)
      orgHashes = r3.data ?? []
    } catch { }
    const weekly_active_orgs = new Set(orgHashes.map((r) => r.org_id_hash)).size

    let referralSignup = 0
    let referralVisit = 0
    try {
      const r4 = await service.from('growth_events').select('id', { count: 'exact', head: true }).eq('event_type', 'referral_signup').gte('created_at', sevenDaysAgo)
      referralSignup = r4.count ?? 0
    } catch { }
    try {
      const r5 = await service.from('growth_events').select('id', { count: 'exact', head: true }).eq('event_type', 'referral_visit').gte('created_at', sevenDaysAgo)
      referralVisit = r5.count ?? 0
    } catch { }
    const referral_conversion_rate =
      referralVisit > 0 ? referralSignup / referralVisit : 0

    let upgradeShown = 0
    let upgradeClicked = 0
    try {
      const r6 = await service.from('growth_events').select('id', { count: 'exact', head: true }).eq('event_type', 'upgrade_prompt_shown').gte('created_at', sevenDaysAgo)
      upgradeShown = r6.count ?? 0
    } catch { }
    try {
      const r7 = await service.from('growth_events').select('id', { count: 'exact', head: true }).eq('event_type', 'upgrade_clicked').gte('created_at', sevenDaysAgo)
      upgradeClicked = r7.count ?? 0
    } catch { }
    const pro_conversion_rate = upgradeShown > 0 ? upgradeClicked / upgradeShown : 0

    let shareCopied = 0
    let taskExecuted = 0
    try {
      const r8 = await service.from('growth_events').select('id', { count: 'exact', head: true }).in('event_type', ['share_copied', 'share_opened']).gte('created_at', sevenDaysAgo)
      shareCopied = r8.count ?? 0
    } catch { }
    try {
      const r9 = await service.from('growth_events').select('id', { count: 'exact', head: true }).eq('event_type', 'task_executed').gte('created_at', sevenDaysAgo)
      taskExecuted = r9.count ?? 0
    } catch { }
    const share_rate = taskExecuted > 0 ? shareCopied / taskExecuted : 0

    let embedClick = 0
    let embedImpression = 0
    try {
      const r10 = await service.from('growth_events').select('id', { count: 'exact', head: true }).eq('event_type', 'embed_click').gte('created_at', sevenDaysAgo)
      embedClick = r10.count ?? 0
    } catch { }
    try {
      const r11 = await service.from('growth_events').select('id', { count: 'exact', head: true }).in('event_type', ['embed_loaded', 'embed_impression']).gte('created_at', sevenDaysAgo)
      embedImpression = r11.count ?? 0
    } catch { }
    const embed_click_rate = embedImpression > 0 ? embedClick / embedImpression : 0

    return NextResponse.json({
      first_command_success_rate,
      weekly_active_orgs,
      referral_conversion_rate,
      pro_conversion_rate,
      share_rate,
      embed_click_rate,
    })
  } catch (e) {
    console.error('[GrowthAPI]', e)
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}
