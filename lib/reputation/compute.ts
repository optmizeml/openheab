/**
 * External Trust & Operational Reputation Layer — Reputation computation.
 * Derives factual, verifiable reputation metrics from protocol history.
 * No PII, no marketing, purely operational.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createHash } from 'crypto'

/**
 * Derive organization fingerprint from organization ID (public identifier).
 */
export function deriveOrgFingerprint(organizationId: string): string {
  return createHash('sha256').update(organizationId).digest('hex').slice(0, 32)
}

export interface OperationalReputation {
  reliability: {
    irreversible_rate_30d: number
    conflict_rate_30d: number
    average_resolution_seconds: number
    temporal_accuracy: number
  }
  network: {
    active_counterparties: number
    dependent_counterparties: number
    critical_counterparties: number
  }
  execution: {
    executions_completed_7d: number
    executions_blocked_by_contract_7d: number
    manual_interventions_7d: number
  }
  intents: {
    fulfilled_intents_30d: number
    blocked_intents_30d: number
  }
  derived_status: 'stable' | 'highly_stable' | 'operational_backbone'
}

/**
 * Compute operational reputation for an organization.
 */
export async function computeOperationalReputation(
  supabase: SupabaseClient,
  organizationId: string
): Promise<OperationalReputation> {
  const now = new Date()
  const since30d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString()
  const since7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString()

  // Reliability metrics
  const { data: execEvents30d } = await supabase
    .from('execution_events')
    .select('finality_level, canonical, conflict_count')
    .eq('organization_id', organizationId)
    .gte('created_at', since30d)

  const totalEvents = execEvents30d?.length ?? 0
  const irreversibleCount = execEvents30d?.filter((e: any) => e.finality_level === 'irreversible').length ?? 0
  const irreversibleRate = totalEvents > 0 ? irreversibleCount / totalEvents : 0

  const conflictCount = execEvents30d?.reduce((sum: number, e: any) => sum + (Number(e.conflict_count) || 0), 0) ?? 0
  const conflictRate = totalEvents > 0 ? conflictCount / totalEvents : 0

  // Average resolution seconds (from settlement timing or finalization patterns)
  const { data: finalizationPatterns } = await supabase
    .from('network_finalization_patterns')
    .select('avg_seconds_to_irreversible')
    .eq('org_id', organizationId)
    .gte('window_start', since30d)

  const avgResolutionSeconds =
    finalizationPatterns && finalizationPatterns.length > 0
      ? finalizationPatterns.reduce((sum: number, p: any) => sum + (Number(p.avg_seconds_to_irreversible) || 0), 0) /
        finalizationPatterns.length
      : 0

  // Temporal accuracy (from network_temporal_accuracy)
  const { data: temporalAccuracy } = await supabase
    .from('network_temporal_accuracy')
    .select('accuracy')
    .eq('org_id', organizationId)
    .gte('window_start', since30d)
    .order('window_start', { ascending: false })
    .limit(1)
    .maybeSingle()

  const temporalAccuracyValue = temporalAccuracy ? Number(temporalAccuracy.accuracy) : 0

  // Network metrics
  const { data: networkEdges } = await supabase
    .from('network_edges')
    .select('org_b_fingerprint, irreversible_count, reliance_count, must_rely_count')
    .eq('org_a_id', organizationId)
    .gte('last_seen_at', since30d)

  const activeCounterparties = new Set(networkEdges?.map((e: any) => e.org_b_fingerprint) ?? []).size
  const dependentCounterparties =
    networkEdges?.filter((e: any) => (Number(e.reliance_count) || 0) > 0).length ?? 0
  const criticalCounterparties =
    networkEdges?.filter((e: any) => (Number(e.must_rely_count) || 0) > 0).length ?? 0

  // Execution metrics (7d)
  const { data: runs7d } = await supabase
    .from('execution_runs')
    .select('status')
    .eq('org_id', organizationId)
    .gte('started_at', since7d)

  const executionsCompleted = runs7d?.filter((r: any) => r.status === 'succeeded').length ?? 0
  const executionsBlocked = runs7d?.filter((r: any) => r.status === 'blocked_by_contract').length ?? 0

  // Manual interventions (from sidecar_plan_requests with manual_login_required)
  const { data: manualLogins } = await supabase
    .from('sidecar_plan_requests')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('status', 'manual_login_required')
    .gte('created_at', since7d)

  const manualInterventions = manualLogins?.length ?? 0

  // Intent metrics (30d)
  const { data: intents30d } = await supabase
    .from('operational_intents')
    .select('status')
    .eq('organization_id', organizationId)
    .gte('created_at', since30d)

  const fulfilledIntents = intents30d?.filter((i: any) => i.status === 'fulfilled').length ?? 0
  const blockedIntents = intents30d?.filter((i: any) => i.status === 'blocked').length ?? 0

  // Derived status
  let derivedStatus: 'stable' | 'highly_stable' | 'operational_backbone' = 'stable'

  if (
    criticalCounterparties >= 3 &&
    temporalAccuracyValue > 0.98 &&
    conflictRate < 0.01
  ) {
    derivedStatus = 'operational_backbone'
  } else if (irreversibleRate > 0.95 && temporalAccuracyValue > 0.95) {
    derivedStatus = 'highly_stable'
  }

  return {
    reliability: {
      irreversible_rate_30d: Math.round(irreversibleRate * 10000) / 10000,
      conflict_rate_30d: Math.round(conflictRate * 10000) / 10000,
      average_resolution_seconds: Math.round(avgResolutionSeconds),
      temporal_accuracy: Math.round(temporalAccuracyValue * 10000) / 10000,
    },
    network: {
      active_counterparties: activeCounterparties,
      dependent_counterparties: dependentCounterparties,
      critical_counterparties: criticalCounterparties,
    },
    execution: {
      executions_completed_7d: executionsCompleted,
      executions_blocked_by_contract_7d: executionsBlocked,
      manual_interventions_7d: manualInterventions,
    },
    intents: {
      fulfilled_intents_30d: fulfilledIntents,
      blocked_intents_30d: blockedIntents,
    },
    derived_status: derivedStatus,
  }
}
