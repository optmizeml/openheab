/**
 * Router consistency check (Step 4): block mismatched domain vs plan.
 * e.g. domain=research but plan contains email/calendar; content but execution actions.
 */

import type { ExecutionPlanCanonical, PlanStepCanonical } from './types/canonical'

const EXECUTION_CAPABILITIES = new Set(['email', 'calendar', 'gmail', 'slack', 'browser', 'stripe'])
const EXECUTION_KEYWORDS = /send|email|calendar|schedule|book|pay|submit|post\s+to/i

export interface RouterConsistencyResult {
  ok: boolean
  blockReason?: string
}

export function checkRouterConsistency(
  domain: string,
  actionability: string,
  plan: ExecutionPlanCanonical | null
): RouterConsistencyResult {
  if (!plan?.steps?.length) return { ok: true }

  const steps = plan.steps as PlanStepCanonical[]
  const hasExecutionActions = steps.some((s) => {
    const caps = (s as any).requiredCapabilities as string[] | undefined
    const desc = (s as any).description ?? ''
    if (caps?.some((c) => EXECUTION_CAPABILITIES.has(c))) return true
    if (EXECUTION_KEYWORDS.test(desc)) return true
    return false
  })

  // content / research domain but plan has execution → block
  if ((domain === 'research' || domain === 'content') && actionability === 'pure_content' && hasExecutionActions) {
    return { ok: false, blockReason: 'ROUTER_CONSISTENCY: content/research domain but plan has execution actions' }
  }

  return { ok: true }
}
