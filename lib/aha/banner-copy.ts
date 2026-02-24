/**
 * ExecutionOS v2.6 — AHA banner. One-line transformation. 5–8 words. Human, non-technical.
 */

export function getAhaBanner(params: {
  billing_profile: boolean
  drift_status: string
  policy: string
  reliance_level: string
  stabilityScore?: number
}): string {
  const { billing_profile, drift_status, policy, reliance_level } = params
  if (billing_profile) return 'Payment recorded. Access is confirmed.'
  if (drift_status === 'diverged' || policy === 'reconcile') return 'Systems disagree. Reconciliation is required.'
  if (reliance_level === 'trusted') return 'Stable across all systems now.'
  if (drift_status === 'aligned' && (policy === 'proceed' || policy === 'wait')) return 'All systems agree on outcome.'
  if (drift_status === 'lagging') return 'Systems lagging. Check again shortly.'
  return 'All systems agree on outcome.'
}
