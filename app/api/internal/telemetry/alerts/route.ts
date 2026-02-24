/**
 * INTERNAL TELEMETRY ALERTS — Production alerts endpoint
 * 
 * Reads telemetry rollups + circuit breaker state + budgets + kill switches
 * Returns actionable alerts for production monitoring.
 * No secrets, no PII.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getProtocolMetric } from '@/lib/invariants/metrics'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const
export const dynamic = 'force-dynamic'

export interface Alert {
  id: string
  severity: 'critical' | 'warning' | 'info'
  title: string
  guidance: string
  started_at: string
  key: string
  org_id?: string
  provider?: string
}

const BASE_ALERT_THRESHOLDS = {
  execution_blocked_missing_scope_7d: 100, // Spike threshold
  budget_exceeded_spike: 50, // Per hour
  pairing_429_spike: 10, // Per hour
  sidecar_manual_login_spike: 20, // Per hour
  connector_fail_spike: 50, // Per hour (excluding needs_reauth)
}

/**
 * Get dynamic threshold based on org execution volume.
 * If org volume < 100/week: reduce by 50%
 * If org volume > 10k/week: increase by 200%
 */
async function getDynamicThreshold(
  supabase: ReturnType<typeof createServiceClient>,
  orgId: string | undefined,
  baseThreshold: number
): Promise<number> {
  if (!orgId) {
    return baseThreshold
  }

  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
  const { data: executions } = await supabase
    .from('execution_feed_events')
    .select('id')
    .eq('organization_id', orgId)
    .gte('created_at', sevenDaysAgo.toISOString())

  const volume = executions?.length || 0

  if (volume < 100) {
    return Math.floor(baseThreshold * 0.5) // 50% reduction
  } else if (volume > 10000) {
    return Math.floor(baseThreshold * 2.0) // 200% increase
  }

  return baseThreshold
}

export async function GET(request: NextRequest) {
  try {
    // Verify internal access
    const authHeader = request.headers.get('authorization')
    const expectedSecret = process.env.INTERNAL_TELEMETRY_SECRET || process.env.CRON_SECRET
    if (expectedSecret && authHeader !== `Bearer ${expectedSecret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = createServiceClient()
    const alerts: Alert[] = []
    const now = new Date()
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000)

    // 1. Global kill switch
    if (process.env.EXECUTION_DISABLE_ALL === '1') {
      alerts.push({
        id: 'global_kill_switch',
        severity: 'critical',
        title: 'Global kill switch enabled',
        guidance: 'Execution disabled system-wide. Check EXECUTION_DISABLE_ALL env var.',
        started_at: now.toISOString(),
        key: 'global_kill_switch',
      })
    }

    // 2. Guardian mode
    const { mode: guardianMode } = await getSystemProtocolMode()
    if (guardianMode === 'halted' || guardianMode === 'unsafe') {
      alerts.push({
        id: `guardian_${guardianMode}`,
        severity: 'critical',
        title: `Guardian mode is ${guardianMode}`,
        guidance: guardianMode === 'halted' 
          ? 'System is halted. No execution allowed.'
          : 'System is in unsafe mode. No execution allowed.',
        started_at: now.toISOString(),
        key: `guardian_${guardianMode}`,
      })
    }

    // 3. Org kill switches
    const { data: orgKillSwitches } = await supabase
      .from('org_execution_overrides')
      .select('organization_id, reason_code, updated_at')
      .eq('execution_disabled', true)
      .gte('updated_at', new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString())

    for (const override of orgKillSwitches || []) {
      alerts.push({
        id: `org_kill_switch_${override.organization_id}`,
        severity: 'warning',
        title: `Org kill switch enabled: ${override.organization_id.slice(0, 8)}...`,
        guidance: `Execution disabled for org. Reason: ${override.reason_code || 'UNKNOWN'}`,
        started_at: override.updated_at,
        key: 'org_kill_switch',
        org_id: override.organization_id,
      })
    }

    // 4. Provider circuit breakers (open)
    const { data: openBreakers } = await supabase
      .from('provider_circuit_breakers')
      .select('organization_id, provider, opened_at, failure_count_5m')
      .eq('state', 'open')
      .gte('opened_at', new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString())

    for (const breaker of openBreakers || []) {
      alerts.push({
        id: `circuit_open_${breaker.organization_id}_${breaker.provider}`,
        severity: 'warning',
        title: `Provider ${breaker.provider} circuit open`,
        guidance: `Circuit breaker open after ${breaker.failure_count_5m} failures. Execution blocked until recovery.`,
        started_at: breaker.opened_at,
        key: 'circuit_breaker_open',
        org_id: breaker.organization_id,
        provider: breaker.provider,
      })
    }

    // 5. Execution blocked missing scope spike
    const missingScopeCount = await getProtocolMetric({
      metricName: 'execution_blocked_missing_scope_7d',
    })
    const scopeThreshold = await getDynamicThreshold(
      supabase,
      undefined, // Global metric
      BASE_ALERT_THRESHOLDS.execution_blocked_missing_scope_7d
    )
    if (missingScopeCount >= scopeThreshold) {
      alerts.push({
        id: 'missing_scope_spike',
        severity: 'warning',
        title: 'Execution blocked by missing scopes (spike)',
        guidance: `${missingScopeCount} executions blocked in 7d. Review scope bindings.`,
        started_at: now.toISOString(),
        key: 'execution_blocked_missing_scope_7d',
      })
    }

    // 6. Budget exceeded spike (check recent feed events)
    const { data: budgetBlocks } = await supabase
      .from('execution_feed_events')
      .select('id, organization_id')
      .eq('human_summary', 'Execution paused — rate limit reached.')
      .gte('created_at', oneHourAgo.toISOString())

    // Group by org and check thresholds
    const orgBudgetCounts = new Map<string, number>()
    for (const block of budgetBlocks || []) {
      const orgId = (block as any).organization_id
      if (orgId) {
        orgBudgetCounts.set(orgId, (orgBudgetCounts.get(orgId) || 0) + 1)
      }
    }

    for (const [orgId, count] of orgBudgetCounts.entries()) {
      const threshold = await getDynamicThreshold(
        supabase,
        orgId,
        BASE_ALERT_THRESHOLDS.budget_exceeded_spike
      )
      if (count >= threshold) {
        alerts.push({
          id: `budget_exceeded_spike_${orgId}`,
          severity: 'info',
          title: `Budget exceeded spike: ${orgId.slice(0, 8)}...`,
          guidance: `${count} executions blocked by budget in last hour.`,
          started_at: oneHourAgo.toISOString(),
          key: 'budget_exceeded_spike',
          org_id: orgId,
        })
      }
    }

    // 7. Pairing 429 spike (check pairing_sessions)
    const { data: pairing429s } = await supabase
      .from('pairing_sessions')
      .select('id')
      .eq('status', 'rate_limited')
      .gte('created_at', oneHourAgo.toISOString())

    const pairingThreshold = BASE_ALERT_THRESHOLDS.pairing_429_spike
    if ((pairing429s?.length || 0) >= pairingThreshold) {
      alerts.push({
        id: 'pairing_429_spike',
        severity: 'warning',
        title: 'Pairing rate limit spike',
        guidance: `${pairing429s?.length || 0} pairing sessions rate limited in last hour.`,
        started_at: oneHourAgo.toISOString(),
        key: 'pairing_429_spike',
      })
    }

    // 8. Sidecar manual login spike
    const manualLoginCount = await getProtocolMetric({
      metricName: 'execution_sidecar_manual_login_7d',
    })
    const manualLoginThreshold = BASE_ALERT_THRESHOLDS.sidecar_manual_login_spike
    if (manualLoginCount >= manualLoginThreshold) {
      alerts.push({
        id: 'sidecar_manual_login_spike',
        severity: 'info',
        title: 'Sidecar manual login spike',
        guidance: `${manualLoginCount} manual login requests in 7d. Review authentication flow.`,
        started_at: now.toISOString(),
        key: 'sidecar_manual_login_spike',
      })
    }

    // 9. Connector fail spike (excluding needs_reauth)
    const connectorFailCount = await getProtocolMetric({
      metricName: 'execution_connector_fail_7d',
    })
    const connectorNeedsReauth = await supabase
      .from('connector_execution_queue')
      .select('id')
      .eq('status', 'blocked_needs_reauth')
      .gte('created_at', new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString())

    const nonAuthFailures = connectorFailCount - (connectorNeedsReauth.data?.length || 0)
    const connectorFailThreshold = BASE_ALERT_THRESHOLDS.connector_fail_spike
    if (nonAuthFailures >= connectorFailThreshold) {
      alerts.push({
        id: 'connector_fail_spike',
        severity: 'warning',
        title: 'Connector failure spike (non-auth)',
        guidance: `${nonAuthFailures} connector failures (excluding auth) in 7d. Review provider stability.`,
        started_at: now.toISOString(),
        key: 'connector_fail_spike',
      })
    }

    // Sort by severity (critical > warning > info)
    const severityOrder = { critical: 0, warning: 1, info: 2 }
    alerts.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity])

    return NextResponse.json({
      alerts,
      generated_at: now.toISOString(),
      count: alerts.length,
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Failed to generate alerts'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
