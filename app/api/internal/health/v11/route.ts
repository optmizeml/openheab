/**
 * V12.3 — Health Dashboard Lock
 * Internal-only. Adds strict_mode_status, circuit_breakers_open, template_disabled_count, etc.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getFirstCommandSuccessRate24h } from '@/lib/metrics/v9-alerts'
import { isStrictModeEnabled } from '@/lib/v11/health-guard'
import { getOpenCircuitKeys } from '@/lib/v12_3/system-circuit-breaker'
import { getV12_3ExposureLevel, isV12_3KillSwitchActive } from '@/lib/v12_4/feature-flags'
import {
  getAnomalyStatus,
  getLastAutoAdjustmentTimestamp,
} from '@/lib/v12_4/live-anomaly-detector'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const service = createServiceClient()

    const firstCommandSuccessRate = await getFirstCommandSuccessRate24h(supabase)

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
    const { data: recentCommands } = await service
      .from('command_requests')
      .select('created_at, updated_at')
      .gte('created_at', sevenDaysAgo)
      .limit(1000)

    const durations = (recentCommands ?? [])
      .map((c: any) => {
        const created = new Date(c.created_at).getTime()
        const updated = new Date(c.updated_at).getTime()
        return (updated - created) / 1000 // seconds
      })
      .filter((d: number) => d > 0 && d < 300) // Filter outliers

    durations.sort((a: number, b: number) => a - b)
    const p95Index = Math.floor(durations.length * 0.95)
    const timeToFirstOutcomeP95 = durations[p95Index] ?? 0

    // Browser failure rate
    const { count: browserTotal } = await service
      .from('execution_events')
      .select('id', { count: 'exact', head: true })
      .eq('action_family', 'browser')
      .gte('created_at', sevenDaysAgo)

    const { count: browserFailed } = await service
      .from('execution_events')
      .select('id', { count: 'exact', head: true })
      .eq('action_family', 'browser')
      .eq('status', 'failed')
      .gte('created_at', sevenDaysAgo)

    const browserFailureRate =
      (browserTotal ?? 0) > 0 ? ((browserFailed ?? 0) / (browserTotal ?? 0)) : 0

    // Runtime failure rate
    const { count: runtimeTotal } = await service
      .from('execution_events')
      .select('id', { count: 'exact', head: true })
      .eq('action_family', 'runtime')
      .gte('created_at', sevenDaysAgo)

    const { count: runtimeFailed } = await service
      .from('execution_events')
      .select('id', { count: 'exact', head: true })
      .eq('action_family', 'runtime')
      .eq('status', 'failed')
      .gte('created_at', sevenDaysAgo)

    const runtimeFailureRate =
      (runtimeTotal ?? 0) > 0 ? ((runtimeFailed ?? 0) / (runtimeTotal ?? 0)) : 0

    // Queue depth
    const { count: queueDepth } = await service
      .from('execution_jobs_v6')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'queued')

    // Load shed events
    const { count: loadShedEvents } = await service
      .from('growth_events')
      .select('id', { count: 'exact', head: true })
      .eq('event_type', 'load_shed_events')
      .gte('created_at', sevenDaysAgo)

    // Drift rate (7d)
    const { count: driftEvents } = await service
      .from('execution_events')
      .select('id', { count: 'exact', head: true })
      .like('explanation->>reason', '%drift%')
      .gte('created_at', sevenDaysAgo)

    const driftRate7d = (driftEvents ?? 0) / Math.max((recentCommands?.length ?? 1), 1)

    // Fragility avg (simplified - would calculate from actual fragility scores)
    const fragilityAvg = 0.85 // Placeholder

    // Authority compression rate
    const { count: authorityUpgrades } = await service
      .from('authority_magic_shown')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', sevenDaysAgo)

    const authorityCompressionRate = (authorityUpgrades ?? 0) / Math.max((recentCommands?.length ?? 1), 1)

    // Share link usage
    const { count: shareCopied } = await service
      .from('growth_events')
      .select('id', { count: 'exact', head: true })
      .eq('event_type', 'share_copied')
      .gte('created_at', sevenDaysAgo)

    const shareLinkUsage = (shareCopied ?? 0) / Math.max((recentCommands?.length ?? 1), 1)

    // V12.3: Strict mode status (org-agnostic for dashboard; would pass org in multi-tenant)
    const { data: member } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle()
    const orgId = (member as { organization_id?: string } | null)?.organization_id
    const strict_mode_status = orgId ? await isStrictModeEnabled(service, orgId) : false

    const circuit_breakers_open = getOpenCircuitKeys()

    let templateDisabledCount = 0
    try {
      const r = await service.from('browser_template_health').select('domain', { count: 'exact', head: true }).eq('disabled', true)
      templateDisabledCount = r.count ?? 0
    } catch { }

    let autofillSuccess = 0
    try {
      const r = await service.from('growth_events').select('id', { count: 'exact', head: true }).eq('event_type', 'system_autofill_success').gte('created_at', sevenDaysAgo)
      autofillSuccess = r.count ?? 0
    } catch { }
    const autofill_success_rate = (recentCommands?.length ?? 0) > 0
      ? autofillSuccess / Math.max(recentCommands!.length, 1)
      : 0

    // V12.3 sign-off: first_command_non_dead_end_rate, system_autodetect_success_rate (non-sensitive)
    const first_command_non_dead_end_rate = firstCommandSuccessRate
    const system_autodetect_success_rate = autofill_success_rate

    // V12.4: Rollout layer (no org-level data)
    const current_exposure_percent = getV12_3ExposureLevel()
    const kill_switch_status = isV12_3KillSwitchActive()
    const anomaly_status = getAnomalyStatus()
    const last_auto_adjustment_timestamp = getLastAutoAdjustmentTimestamp()

    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    let soloSuggested = 0
    let soloApproved = 0
    let soloSuccess = 0
    try {
      const r = await service.from('growth_events').select('id', { count: 'exact', head: true }).eq('event_type', 'solo_autofix_suggested').gte('created_at', since24h)
      soloSuggested = r.count ?? 0
    } catch { }
    try {
      const r = await service.from('growth_events').select('id', { count: 'exact', head: true }).eq('event_type', 'solo_autofix_approved').gte('created_at', since24h)
      soloApproved = r.count ?? 0
    } catch { }
    try {
      const r = await service.from('growth_events').select('id', { count: 'exact', head: true }).eq('event_type', 'solo_autofix_success').gte('created_at', since24h)
      soloSuccess = r.count ?? 0
    } catch { }
    const solo_autofix_accept_rate = soloSuggested > 0 ? soloApproved / soloSuggested : 0
    const solo_autofix_success_rate = soloApproved > 0 ? soloSuccess / soloApproved : 0

    let activeRoutinesCount = 0
    try {
      const r = await service.from('operator_routines').select('id', { count: 'exact', head: true }).eq('active', true)
      activeRoutinesCount = r.count ?? 0
    } catch { }

    let routineExecuted = 0
    let routineTotal = 0
    let routineApprovals = 0
    try {
      const r = await service.from('growth_events').select('id', { count: 'exact', head: true }).eq('event_type', 'routine_run_executed').gte('created_at', since24h)
      routineExecuted = r.count ?? 0
    } catch { }
    try {
      const r = await service.from('growth_events').select('id', { count: 'exact', head: true }).in('event_type', ['routine_run_executed', 'routine_run_created_approval', 'routine_run_no_action', 'routine_run_blocked', 'routine_run_failed']).gte('created_at', since24h)
      routineTotal = r.count ?? 0
    } catch { }
    const routineExecutionSuccessRate = routineTotal > 0 ? routineExecuted / routineTotal : 0
    try {
      const r = await service.from('growth_events').select('id', { count: 'exact', head: true }).eq('event_type', 'routine_run_created_approval').gte('created_at', since24h)
      routineApprovals = r.count ?? 0
    } catch { }
    const routineApprovalRate = routineTotal > 0 ? routineApprovals / routineTotal : 0

    return NextResponse.json({
      first_command_success_rate: firstCommandSuccessRate,
      first_command_non_dead_end_rate,
      system_autodetect_success_rate,
      time_to_first_outcome_p95: timeToFirstOutcomeP95,
      browser_failure_rate: browserFailureRate,
      runtime_failure_rate: runtimeFailureRate,
      queue_depth: queueDepth ?? 0,
      load_shed_events: loadShedEvents ?? 0,
      drift_rate_7d: driftRate7d,
      fragility_avg: fragilityAvg,
      authority_compression_rate: authorityCompressionRate,
      share_link_usage: shareLinkUsage,
      strict_mode_status,
      circuit_breakers_open: circuit_breakers_open.length,
      template_disabled_count: templateDisabledCount,
      autofill_success_rate,
      current_exposure_percent,
      kill_switch_status,
      anomaly_status,
      last_auto_adjustment_timestamp,
solo_autofix_accept_rate,
      solo_autofix_success_rate,
      active_routines_count: activeRoutinesCount ?? 0,
      routine_execution_success_rate: routineExecutionSuccessRate,
      routine_approval_rate: routineApprovalRate,
    })
  } catch (e) {
    console.error('[V11Health]', e)
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}
