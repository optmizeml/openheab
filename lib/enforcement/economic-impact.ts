/**
 * ECONOMIC ENFORCEMENT LAYER — Operational cost events and economic impact
 */

import { createClient } from '@/lib/supabase/server'

export type CostEventType = 'violation' | 'review_avoided' | 'remediation_triggered' | 'reversal_success'

export async function recordCostEvent(
  externalSystem: string,
  eventType: CostEventType,
  options: {
    organizationId?: string
    preventedCost?: number
    incurredCost?: number
    violationCount?: number
    reviewTimeSavedMinutes?: number
  }
): Promise<void> {
  const supabase = await createClient()
  await supabase.from('operational_cost_events').insert({
    organization_id: options.organizationId ?? null,
    external_system: externalSystem,
    event_type: eventType,
    prevented_cost: options.preventedCost ?? null,
    incurred_cost: options.incurredCost ?? null,
    violation_count: options.violationCount ?? 1,
    review_time_saved_minutes: options.reviewTimeSavedMinutes ?? null,
    timestamp: new Date().toISOString(),
  })
}

export async function getEconomicImpact(
  externalSystem: string,
  options?: { organizationId?: string; lastNDays?: number }
): Promise<{
  preventedCostPer1000: number
  incurredCostPer1000: number
  violationCount: number
  reviewTimeSavedMinutes: number
  message: string
}> {
  const supabase = await createClient()
  const since = options?.lastNDays
    ? new Date(Date.now() - options.lastNDays * 24 * 60 * 60 * 1000).toISOString()
    : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()

  let query = supabase
    .from('operational_cost_events')
    .select('event_type, prevented_cost, incurred_cost, violation_count, review_time_saved_minutes')
    .eq('external_system', externalSystem)
    .gte('timestamp', since)

  if (options?.organizationId) {
    query = query.or(`organization_id.eq.${options.organizationId},organization_id.is.null`)
  }

  const { data } = await query

  let totalPrevented = 0
  let totalIncurred = 0
  let totalViolations = 0
  let totalReviewSaved = 0
  let operationCount = 0

  for (const row of data ?? []) {
    const r = row as any
    totalPrevented += Number(r.prevented_cost ?? 0)
    totalIncurred += Number(r.incurred_cost ?? 0)
    totalViolations += Number(r.violation_count ?? 0)
    totalReviewSaved += Number(r.review_time_saved_minutes ?? 0)
    operationCount += 1
  }

  const scale = operationCount > 0 ? 1000 / Math.max(1, operationCount) : 0
  const preventedCostPer1000 = totalPrevented * scale
  const incurredCostPer1000 = totalIncurred * scale

  return {
    preventedCostPer1000,
    incurredCostPer1000,
    violationCount: totalViolations,
    reviewTimeSavedMinutes: totalReviewSaved,
    message: `Integrating ExecutionOS prevents approximately $${preventedCostPer1000.toFixed(0)} operational cost per 1000 operations (estimated).`,
  }
}
