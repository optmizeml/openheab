/**
 * Intent→Plan lock (HARD GATE): compare intent receipt vs plan before any step execution.
 * Returns ok or mismatch with reasonCode + clarification options. Prevents wrong-task execution.
 */

import type { ExecutionPlanCanonical } from './types/canonical'
import { checkIntentPlanAlignment, buildClarificationOptions, type TaskAlignmentResult } from './task-alignment'

export interface IntentReceipt {
  /** Router-derived domain (e.g. email, browser, content) */
  domain?: string
  /** User intent / parsed goal text (keywords used for alignment) */
  parsedGoal: string
}

export type IntentPlanLockReasonCode = TaskAlignmentResult['reason'] extends infer R ? R : never

export interface IntentPlanLockOk {
  ok: true
}

export interface IntentPlanLockMismatch {
  ok: false
  reasonCode: IntentPlanLockReasonCode
  options: Array<{ id: string; label: string; intentText: string }>
  alignment: TaskAlignmentResult
}

export type IntentPlanLockResult = IntentPlanLockOk | IntentPlanLockMismatch

/**
 * Compare intent receipt (domain + parsedGoal keywords) vs plan first executable step and requiredCapabilities.
 * Returns { ok: true } or { ok: false, reasonCode, options } for clarification.
 * Options are 3–5 chips from buildClarificationOptions (reused).
 */
export function assertIntentPlanLock(
  intentReceipt: IntentReceipt,
  canonicalPlan: ExecutionPlanCanonical
): IntentPlanLockResult {
  const intentText = (intentReceipt.parsedGoal || '').trim()
  const alignment = checkIntentPlanAlignment(intentText, canonicalPlan)

  if (alignment.aligned) {
    // Optional: strict domain check when router provided domain maps to action domain and plan has first step
    const actionDomains = new Set(['email', 'calendar', 'browser', 'content', 'research'])
    const routerToAction: Record<string, string> = { content: 'content', sales: 'email', admin: 'calendar' }
    const intentActionDom = intentReceipt.domain ? (routerToAction[intentReceipt.domain] ?? intentReceipt.domain) : null
    if (intentActionDom && actionDomains.has(intentActionDom) && canonicalPlan.steps.length > 0) {
      const stepDom = stepDomainFromPlanStep(canonicalPlan.steps[0])
      if (stepDom && stepDom !== intentActionDom) {
        const firstStep = canonicalPlan.steps[0]
        const firstStepSummary = (firstStep.title || firstStep.description || firstStep.action?.type || 'First step').toString().slice(0, 120)
        const mismatchAlignment: TaskAlignmentResult = {
          aligned: false,
          reason: 'PLAN_MISMATCH',
          firstStepSummary,
          suggestion: `The plan starts with: "${firstStepSummary}". Is that what you meant, or should I replan for: ${intentText.slice(0, 80)}?`,
        }
        const options = buildClarificationOptions(mismatchAlignment, intentText)
        return {
          ok: false,
          reasonCode: 'PLAN_MISMATCH',
          options: options.map((o) => ({ id: o.id, label: o.label, intentText: o.intentText })),
          alignment: mismatchAlignment,
        }
      }
    }
    return { ok: true }
  }

  const options = buildClarificationOptions(alignment, intentText)
  return {
    ok: false,
    reasonCode: alignment.reason ?? 'PLAN_MISMATCH',
    options: options.map((o) => ({ id: o.id, label: o.label, intentText: o.intentText })),
    alignment,
  }
}

function stepDomainFromPlanStep(step: { action?: { type?: string }; title?: string; description?: string }): string | null {
  const type = (step.action?.type || '').toLowerCase()
  const desc = ((step.title || '') + ' ' + (step.description || '')).toLowerCase().replace(/\s+/g, ' ').trim()
  if (type.includes('email') || desc.includes('email') || desc.includes('gmail')) return 'email'
  if (type.includes('calendar') || desc.includes('calendar') || desc.includes('schedule') || desc.includes('meeting')) return 'calendar'
  if (type.includes('browser') || type.includes('web.') || desc.includes('website') || desc.includes('form') || desc.includes('apply')) return 'browser'
  if (type.includes('content') || desc.includes('write') || desc.includes('draft') || desc.includes('post')) return 'content'
  if (type.includes('research') || type.includes('search') || desc.includes('research')) return 'research'
  return null
}
