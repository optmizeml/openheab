/**
 * V5.1 — Mass-market tiers. Never block verification or clearing; only activation beyond limits.
 */

export const V51_FREE = {
  active_goals: 1,
  standalone_intents: 3,
  authority_compression: false,
  browser_executions_per_day: 5,
  runtime_node: false,
} as const

export const V51_GROWTH = {
  active_goals: -1, // unlimited
  standalone_intents: -1,
  authority_compression: true,
  browser_executions_per_day: -1,
  runtime_node: true,
} as const

export const V51_ENTERPRISE = {
  ...V51_GROWTH,
  cross_org_links: true,
  sla: true,
  audit_export: true,
} as const

/** Map plan_id to tier; used for upgrade_required, never for blocking verification. */
export function tierFromPlanId(planId: string): 'free' | 'growth' | 'enterprise' {
  const p = (planId ?? '').toLowerCase()
  if (p === 'elite') return 'enterprise'
  if (p === 'pro') return 'growth'
  return 'free'
}
