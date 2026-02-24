/**
 * LICL — Risk pool metrics. Coverage thresholds can adjust from pool performance.
 */

import { createClient } from '@/lib/supabase/server'

export async function updateRiskPoolMetrics(
  organizationId: string | null,
  options?: { newCoveredExecution?: boolean; newContradiction?: boolean; newPayout?: number }
): Promise<void> {
  const supabase = await createClient()
  const scope: 'global' | 'organization' = organizationId ? 'organization' : 'global'

  const { data: existing } = await supabase
    .from('risk_pool_metrics')
    .select('id, total_covered_executions, contradiction_count, total_payout, total_coverage_amount')
    .eq('scope', scope)
    .or(organizationId ? `organization_id.eq.${organizationId}` : 'organization_id.is.null')
    .single()

  let totalCovered = (existing as any)?.total_covered_executions ?? 0
  let contradictionCount = (existing as any)?.contradiction_count ?? 0
  let totalPayout = Number((existing as any)?.total_payout ?? 0)
  let totalCoverageAmount = Number((existing as any)?.total_coverage_amount ?? 0)

  if (options?.newCoveredExecution) totalCovered += 1
  if (options?.newContradiction) contradictionCount += 1
  if (options?.newPayout != null) totalPayout += options.newPayout

  const contradictionRate = totalCovered > 0 ? contradictionCount / totalCovered : 0
  const payoutRatio = totalCoverageAmount > 0 ? totalPayout / totalCoverageAmount : 0
  const rollingConfidenceAdjustment = Math.max(0, 0.1 - contradictionRate * 0.2)

  await supabase
    .from('risk_pool_metrics')
    .upsert(
      {
        organization_id: organizationId ?? null,
        scope,
        total_covered_executions: totalCovered,
        contradiction_count: contradictionCount,
        contradiction_rate: contradictionRate,
        total_payout: totalPayout,
        total_coverage_amount: totalCoverageAmount,
        payout_ratio: payoutRatio,
        rolling_confidence_adjustment: rollingConfidenceAdjustment,
        computed_at: new Date().toISOString(),
      },
      { onConflict: 'organization_id,scope' }
    )
}
