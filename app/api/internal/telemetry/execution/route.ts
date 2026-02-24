/**
 * INTERNAL TELEMETRY — Operational telemetry endpoint (INTERNAL_CONTROL)
 * 7-day rollups of execution metrics, no secrets, no PII
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { computeExecutionQualityScore } from '@/lib/execution/quality-score'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    // Verify internal access (admin or service)
    const authHeader = request.headers.get('authorization')
    const expectedSecret = process.env.INTERNAL_TELEMETRY_SECRET || process.env.CRON_SECRET
    if (expectedSecret && authHeader !== `Bearer ${expectedSecret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = createServiceClient()
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000)

    // Pairing sessions rollup
    const { data: pairingStats } = await supabase
      .from('pairing_sessions')
      .select('status, created_at, claimed_at')
      .gte('created_at', sevenDaysAgo.toISOString())

    const pairingRollup = {
      created: pairingStats?.filter((s) => s.status === 'created').length || 0,
      claimed: pairingStats?.filter((s) => s.status === 'claimed').length || 0,
      expired: pairingStats?.filter((s) => s.status === 'expired').length || 0,
    }

    // Execute decisions rollup (from feed events)
    const { data: feedEvents } = await supabase
      .from('execution_feed_events')
      .select('status, human_summary')
      .gte('created_at', sevenDaysAgo.toISOString())

    const executeDecisions = {
      enqueued: feedEvents?.filter((e) => e.status === 'pending').length || 0,
      executed: feedEvents?.filter((e) => e.status === 'executed').length || 0,
      skipped: feedEvents?.filter((e) => e.status === 'skipped').length || 0,
      blocked: feedEvents?.filter((e) => e.status === 'blocked').length || 0,
      manual_login: feedEvents?.filter((e) => e.human_summary?.toLowerCase().includes('manual login')).length || 0,
    }

    // Connector execution rollup
    const { data: connectorRuns } = await supabase
      .from('connector_execution_queue')
      .select('status, created_at')
      .gte('created_at', sevenDaysAgo.toISOString())

    const connectorRollup = {
      ok: connectorRuns?.filter((r) => r.status === 'succeeded').length || 0,
      fail: connectorRuns?.filter((r) => r.status === 'failed').length || 0,
      throttled: connectorRuns?.filter((r) => r.status === 'throttled').length || 0,
    }

    // Sidecar execution rollup (from feed events with sourceType='runtime')
    const sidecarRollup = {
      ok: feedEvents?.filter((e) => e.status === 'executed' && e.human_summary?.includes('sidecar')).length || 0,
      fail: feedEvents?.filter((e) => e.status === 'failed' && e.human_summary?.includes('sidecar')).length || 0,
      manual_login: feedEvents?.filter((e) => e.human_summary?.toLowerCase().includes('manual login') && e.human_summary?.includes('sidecar')).length || 0,
    }

    // Runtime node rollup (from execution_runs)
    const { data: runtimeRuns } = await supabase
      .from('execution_runs')
      .select('status, created_at')
      .gte('created_at', sevenDaysAgo.toISOString())
      .eq('plane', 'runtime_node')

    const runtimeRollup = {
      ok: runtimeRuns?.filter((r) => r.status === 'succeeded').length || 0,
      fail: runtimeRuns?.filter((r) => r.status === 'failed').length || 0,
      capacity_429: 0, // Track separately if needed
    }

    // Undo usage
    const { data: undoEvents } = await supabase
      .from('execution_feed_events')
      .select('id')
      .gte('created_at', sevenDaysAgo.toISOString())
      .not('undo_token', 'is', null)
      .not('undo_until', 'is', null)

    const undoUsed = undoEvents?.length || 0

    // Top failure reasons (last 24h)
    const { data: recentFailures } = await supabase
      .from('execution_feed_events')
      .select('human_summary')
      .gte('created_at', twentyFourHoursAgo.toISOString())
      .eq('status', 'failed')

    const failureReasons = new Map<string, number>()
    recentFailures?.forEach((f) => {
      const reason = f.human_summary?.toLowerCase() || 'unknown'
      // Extract reason codes (simplified)
      if (reason.includes('blocked')) failureReasons.set('blocked', (failureReasons.get('blocked') || 0) + 1)
      else if (reason.includes('scope')) failureReasons.set('missing_scope', (failureReasons.get('missing_scope') || 0) + 1)
      else if (reason.includes('manual login')) failureReasons.set('manual_login', (failureReasons.get('manual_login') || 0) + 1)
      else if (reason.includes('guardian')) failureReasons.set('guardian', (failureReasons.get('guardian') || 0) + 1)
      else if (reason.includes('budget') || reason.includes('rate limit')) failureReasons.set('budget_exceeded', (failureReasons.get('budget_exceeded') || 0) + 1)
      else failureReasons.set('other', (failureReasons.get('other') || 0) + 1)
    })

    const topFailureReasons = Array.from(failureReasons.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([reason, count]) => ({ reason, count }))

    // Budget blocks count
    const { data: budgetBlocks } = await supabase
      .from('execution_feed_events')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', sevenDaysAgo.toISOString())
      .eq('status', 'blocked')
      .ilike('human_summary', '%rate limit%')

    const budgetBlocksCount = budgetBlocks?.length || 0

    return NextResponse.json({
      period: '7d',
      pairing_sessions: pairingRollup,
      execute_decisions: executeDecisions,
      connector_execution: connectorRollup,
      sidecar_execution: sidecarRollup,
      runtime_execution: runtimeRollup,
      undo_used: undoUsed,
      top_failure_reasons_24h: topFailureReasons,
      budget_blocks_7d: budgetBlocksCount,
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Internal error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
