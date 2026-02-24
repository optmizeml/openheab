/**
 * APN METRICS — Ambient Proof Nudge Metrics Tracking
 * 
 * Tracks APN emissions and suppressions for observability.
 */

import { incrementProtocolMetric } from '@/lib/invariants/metrics'

export type ApnMetricName =
  | 'apn_emitted'
  | 'apn_suppressed_guardian'
  | 'apn_suppressed_conflict'
  | 'apn_suppressed_counterfactual'
  | 'apn_suppressed_threshold'
  | 'apn_suppressed_noncanonical'

/**
 * Increment APN metric.
 */
export async function incrementApnMetric(
  name: ApnMetricName,
  organizationId?: string,
  labels?: Record<string, string>
): Promise<void> {
  try {
    await incrementProtocolMetric({
      metricName: name,
      organizationId,
    })

    // Log structured event (safe fields only, no PII)
    console.log('[APN Metrics]', {
      metric: name,
      orgId: organizationId || 'unknown',
      labels: labels || {},
      timestamp: new Date().toISOString(),
    })
  } catch (error) {
    // Metrics are best-effort, don't fail operations
    console.warn('[APN Metrics] Failed to increment metric:', error)
  }
}
