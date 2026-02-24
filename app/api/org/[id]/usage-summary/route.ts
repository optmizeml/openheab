/**
 * ExecutionOS v2.5/v2.7 — Usage summary for dashboard. Calm analytics. Tier + limits. INTERNAL_UI only.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getOrganizationUsage, isWithinFreeTier, FREE_TIER_SUBJECTS_PER_MONTH } from '@/lib/monetization/usage-limits'
import { getOrganizationFeatures } from '@/lib/monetization/feature-flags'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

function currentMonthKey(): string {
  const d = new Date()
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

type Tier = 'free' | 'growth' | 'enterprise'

function deriveTier(features: { audit_export: boolean; economic_weight: boolean; extended_history?: boolean; sla_priority?: boolean }): Tier {
  if (features.sla_priority || features.extended_history) return 'enterprise'
  if (features.audit_export || features.economic_weight) return 'growth'
  return 'free'
}

export async function GET(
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

    const usage = await getOrganizationUsage(supabase, organizationId)
    const withinLimits = await isWithinFreeTier(supabase, organizationId)
    const features = await getOrganizationFeatures(supabase, organizationId)
    const tier = deriveTier(features)
    const month = currentMonthKey()
    const service = createServiceClient()
    const { data: latency } = await service
      .from('clearing_latency_metrics')
      .select('avg_latency_ms, p95_latency_ms')
      .eq('organization_id', organizationId)
      .eq('month', month)
      .maybeSingle()

    const stability_average = latency?.avg_latency_ms != null
      ? Math.max(0, 1 - Number(latency.avg_latency_ms) / 1000)
      : null

    return NextResponse.json({
      monthly_subjects: usage.subjects_cleared,
      drift_events: usage.drift_events,
      reliance_upgrades: 0,
      stability_average,
      tier,
      limits: {
        subjects_per_month: FREE_TIER_SUBJECTS_PER_MONTH,
        advanced_signals: withinLimits,
      },
      within_limits: withinLimits,
    })
  } catch (e) {
    console.error('[UsageSummary]', e)
    return NextResponse.json({ error: 'Usage unavailable' }, { status: 500 })
  }
}
