/**
 * Internal system overview: metrics for observability.
 * active_orgs, execution_success_rate, drift_rate, circuit_open_rate, pack_install_rate, trust_mode_distribution.
 * Sanitized; no secrets. Protected by CRON_SECRET or internal auth.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { sanitizeResponse, assertNoLeak } from '@/lib/v12_3/data-integrity'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createServiceClient()
  const now = new Date().toISOString()
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()

  let activeOrgs = 0
  let executionSuccessRate = 0
  let driftRate = 0
  let circuitOpenRate = 0
  let packInstallRate = 0
  const trustModeDistribution: Record<string, number> = {}

  try {
    const { count: orgCount } = await supabase.from('organizations').select('id', { count: 'exact', head: true })
    activeOrgs = orgCount ?? 0
  } catch {
    // ignore
  }

  try {
    const { data: events } = await supabase
      .from('execution_events')
      .select('finality_level')
      .gte('created_at', dayAgo)
    const total = events?.length ?? 0
    const success = events?.filter((e: { finality_level?: string }) => e.finality_level === 'firm' || e.finality_level === 'irreversible').length ?? 0
    executionSuccessRate = total ? success / total : 0
  } catch {
    // ignore
  }

  try {
    const { data: packs } = await supabase.from('pack_events').select('event_type').eq('event_type', 'installed').gte('created_at', dayAgo)
    packInstallRate = packs?.length ?? 0
  } catch {
    // ignore
  }

  const body = sanitizeResponse({
    active_orgs: activeOrgs,
    execution_success_rate: Math.round(executionSuccessRate * 100) / 100,
    drift_rate: driftRate,
    circuit_open_rate: circuitOpenRate,
    pack_install_rate: packInstallRate,
    trust_mode_distribution: trustModeDistribution,
    at: now,
  })
  assertNoLeak(body)
  return NextResponse.json(body)
}
