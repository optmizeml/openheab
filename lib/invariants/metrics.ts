/**
 * INVARIANT ENFORCEMENT — Protocol adoption metrics
 * Tracks counters for measuring ExecutionOS protocol adoption and compliance.
 */

import { createClient } from '@/lib/supabase/server'

export type MetricName =
  | 'contradiction_denies_7d'
  | 'fast_path_irreversible_7d'
  | 'settlement_pending_over_10m'
  | 'gate_token_usage_rate'
  | 'apn_emitted'
  | 'apn_suppressed_guardian'
  | 'apn_suppressed_conflict'
  | 'apn_suppressed_counterfactual'
  | 'apn_suppressed_threshold'
  | 'apn_suppressed_noncanonical'
  | 'default_publications_planned_7d'
  | 'default_publications_sent_7d'
  | 'default_publications_skipped_missing_destination_7d'
  | 'default_publications_skipped_guardian_degraded_7d'
  | 'default_publications_failed_7d'
  | 'execution_connector_ok_7d'
  | 'execution_connector_fail_7d'
  | 'execution_sidecar_ok_7d'
  | 'execution_sidecar_fail_7d'
  | 'execution_sidecar_manual_login_7d'
  | 'execution_runtime_ok_7d'
  | 'execution_runtime_fail_7d'
  | 'repairs_enqueued_7d'
  | 'repairs_succeeded_7d'
  | 'repairs_blocked_by_contract_7d'
  | 'execution_connector_throttled_7d'
  | 'execution_blocked_missing_scope_7d'
  | 'proposal_plans_generated_7d'
  | 'proposal_accepted_7d'
  | 'proposal_rejected_7d'
  | 'safe_fallback_used_7d'

export async function incrementProtocolMetric(params: {
  metricName: MetricName
  organizationId?: string
  externalSystem?: string
  value?: number
}): Promise<void> {
  try {
    const supabase = await createClient()
    const windowStart = new Date()
    windowStart.setUTCHours(0, 0, 0, 0) // Start of day UTC

    const { data: existing } = await supabase
      .from('protocol_metrics')
      .select('id, metric_value')
      .eq('metric_name', params.metricName)
      .eq('organization_id', params.organizationId ?? null)
      .eq('external_system', params.externalSystem ?? null)
      .eq('window_start', windowStart.toISOString())
      .single()

    const increment = params.value ?? 1

    if (existing) {
      await supabase
        .from('protocol_metrics')
        .update({
          metric_value: (existing.metric_value as number) + increment,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id)
    } else {
      await supabase.from('protocol_metrics').insert({
        metric_name: params.metricName,
        organization_id: params.organizationId ?? null,
        external_system: params.externalSystem ?? null,
        metric_value: increment,
        window_start: windowStart.toISOString(),
      })
    }
  } catch (e) {
    console.error('[Invariants] Failed to increment protocol metric', e)
    // Don't throw - metrics should not break the flow
  }
}

export async function getProtocolMetric(params: {
  metricName: MetricName
  organizationId?: string
  externalSystem?: string
}): Promise<number> {
  try {
    const supabase = await createClient()
    const windowStart = new Date()
    windowStart.setUTCHours(0, 0, 0, 0)

    const { data } = await supabase
      .from('protocol_metrics')
      .select('metric_value')
      .eq('metric_name', params.metricName)
      .eq('organization_id', params.organizationId ?? null)
      .eq('external_system', params.externalSystem ?? null)
      .eq('window_start', windowStart.toISOString())
      .single()

    return (data?.metric_value as number) ?? 0
  } catch (e) {
    console.error('[Invariants] Failed to get protocol metric', e)
    return 0
  }
}
