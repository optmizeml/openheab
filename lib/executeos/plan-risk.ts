/**
 * Plan risk: central logic for when a plan requires user approval before execution.
 * Used in Execute mode to force approval for high-risk plans (browser, payments, irreversible).
 * Assist mode always requires approval (handled in assist-routing).
 */

import { addBreadcrumb } from '@/lib/utils/sentry-integration'
import type { ExecutionPlanCanonical, PlanStepCanonical } from './types/canonical'

export type ExecutionPreference = 'assist' | 'execute'

/** Router output shape we need for domain/risk hints */
export interface RouterOutputForRisk {
  mode?: string
  domain?: string
  risk?: { level?: string }
}

const BROWSER_OPEN_WORLD_INDICATORS = [
  'browser',
  'open_world',
  'website',
  'navigate',
  'fillform',
  'fill_form',
  'submit',
  'checkout',
  'order',
  'post',
  'upload',
]
const PAYMENT_MONEY_INDICATORS = [
  'payment',
  'stripe',
  'charge',
  'pay ',
  'purchase',
  'money',
  'refund',
]
const IRREVERSIBLE_INDICATORS = ['irreversible', 'delete', 'remove', 'cancel subscription', 'external auth']

function stepText(step: PlanStepCanonical | Record<string, unknown>): string {
  const s = step as Record<string, unknown>
  const type = (s.action as { type?: string })?.type ?? (s.requiredCapabilities as string[])?.[0] ?? ''
  const title = String(s.title ?? '')
  const desc = String(s.description ?? '')
  return `${type} ${title} ${desc}`.toLowerCase()
}

function stepIsHighRisk(step: PlanStepCanonical | Record<string, unknown>): boolean {
  const text = stepText(step)
  if (BROWSER_OPEN_WORLD_INDICATORS.some((x) => text.includes(x))) return true
  if (PAYMENT_MONEY_INDICATORS.some((x) => text.includes(x))) return true
  if (IRREVERSIBLE_INDICATORS.some((x) => text.includes(x))) return true
  const s = step as Record<string, unknown>
  if (s.action && typeof (s.action as any).type === 'string' && String((s.action as any).type).toLowerCase() === 'irreversible') return true
  return false
}

/**
 * Returns true when the plan must go through approval before execution.
 * - Assist mode: always true (caller should use shouldAssistPlanOnly for that).
 * - Execute mode: true when plan contains OPEN_WORLD/browser, payments, or irreversible steps.
 */
export function planRequiresApproval(
  routerOutput: RouterOutputForRisk | null,
  plan: ExecutionPlanCanonical | { steps: Array<PlanStepCanonical | Record<string, unknown>> } | null,
  executionMode: ExecutionPreference
): boolean {
  if (executionMode === 'assist') {
    addBreadcrumb('plan_risk: assist mode requires approval', 'plan-risk', 'info', { executionMode })
    return true
  }
  if (!plan?.steps?.length) {
    addBreadcrumb('plan_risk: no steps, no approval required', 'plan-risk', 'info', {})
    return false
  }
  const steps = plan.steps as Array<PlanStepCanonical | Record<string, unknown>>
  for (const step of steps) {
    if (stepIsHighRisk(step)) {
      addBreadcrumb('plan_risk: high-risk step requires approval', 'plan-risk', 'info', {
        executionMode,
        domain: routerOutput?.domain,
        riskLevel: routerOutput?.risk?.level,
      })
      return true
    }
  }
  addBreadcrumb('plan_risk: safe plan, no approval required', 'plan-risk', 'info', { executionMode })
  return false
}
