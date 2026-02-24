/**
 * Task Alignment Check: compare user intent vs planned steps before any side effects.
 * If mismatch, pause and ask for clarification (no silent misroutes).
 */

import type { ExecutionPlanCanonical } from './types/canonical'

export type AlignmentReasonCode = 'PLAN_MISMATCH' | 'AMBIGUOUS_INTENT' | 'MISSING_CONTEXT'

export interface TaskAlignmentResult {
  aligned: boolean
  reason?: AlignmentReasonCode
  firstStepSummary?: string
  suggestion?: string
}

const DOMAIN_KEYWORDS: Record<string, string[]> = {
  email: ['email', 'gmail', 'send email', 'mail', 'inbox', 'reply to', 'forward'],
  calendar: ['calendar', 'schedule', 'meeting', 'event', 'book a slot', 'availability'],
  browser: ['website', 'find a website', 'fill form', 'apply', 'buy', 'book a flight', 'order food', 'browse', 'search the web'],
  content: ['write', 'draft', 'content', 'blog', 'post on social', 'linkedin', 'twitter', 'instagram'],
  research: ['research', 'find out', 'look up', 'search for'],
}

function normalize(s: string): string {
  return (s || '').toLowerCase().replace(/\s+/g, ' ').trim()
}

function intentDomain(intentText: string): string | null {
  const n = normalize(intentText)
  for (const [domain, keywords] of Object.entries(DOMAIN_KEYWORDS)) {
    if (keywords.some((k) => n.includes(k))) return domain
  }
  return null
}

function stepDomain(step: { action?: { type?: string }; title?: string; description?: string }): string | null {
  const type = (step.action?.type || '').toLowerCase()
  const desc = normalize((step.title || '') + ' ' + (step.description || ''))
  if (type.includes('email') || desc.includes('email') || desc.includes('gmail')) return 'email'
  if (type.includes('calendar') || desc.includes('calendar') || desc.includes('schedule') || desc.includes('meeting')) return 'calendar'
  if (type.includes('browser') || type.includes('web.') || desc.includes('website') || desc.includes('form') || desc.includes('apply')) return 'browser'
  if (type.includes('content') || desc.includes('write') || desc.includes('draft') || desc.includes('post')) return 'content'
  if (type.includes('research') || type.includes('search') || desc.includes('research')) return 'research'
  return null
}

/**
 * Compare user intent to plan. Returns aligned: false if first executable step clearly
 * mismatches intent domain (e.g. user said "find a website" but plan starts with email).
 */
export function checkIntentPlanAlignment(
  intentText: string,
  plan: ExecutionPlanCanonical
): TaskAlignmentResult {
  const intent = normalize(intentText)
  if (intent.length < 3) {
    return { aligned: false, reason: 'MISSING_CONTEXT', suggestion: 'What would you like me to do?' }
  }
  if (plan.steps.length === 0) {
    return { aligned: true }
  }
  const firstStep = plan.steps[0]
  const intentDom = intentDomain(intentText)
  const stepDom = stepDomain(firstStep)
  if (intentDom && stepDom && intentDom !== stepDom) {
    const firstStepSummary = (firstStep.title || firstStep.description || firstStep.action?.type || 'First step').toString().slice(0, 120)
    return {
      aligned: false,
      reason: 'PLAN_MISMATCH',
      firstStepSummary,
      suggestion: `The plan starts with: "${firstStepSummary}". Is that what you meant, or should I replan for: ${intentText.slice(0, 80)}?`,
    }
  }
  if (!intentDom && intent.split(' ').length <= 2) {
    return { aligned: false, reason: 'AMBIGUOUS_INTENT', suggestion: 'Can you be more specific about what you want me to do?' }
  }
  return { aligned: true }
}

/**
 * Build a short execution preview summary for the first executable step (for UI / approval).
 */
export function buildExecutionPreviewSummary(
  step: { title?: string; description?: string; action?: { type?: string } },
  appLabel?: string
): string {
  const desc = (step.title || step.description || step.action?.type || 'This step').toString().trim()
  const inApp = appLabel ? ` in ${appLabel}` : ''
  return `I'm about to: ${desc}${inApp}. You can stop anytime.`
}

export interface ClarificationOption {
  id: string
  label: string
  /** Intent text to set and re-run planning (no user typing) */
  intentText: string
}

/**
 * Generate 2-3 clarification options when alignment fails (PLAN_MISMATCH / AMBIGUOUS).
 * Used by ClarifyIntentPanel so user can pick an option and resume without typing.
 */
export function buildClarificationOptions(
  alignment: TaskAlignmentResult,
  intentText: string
): ClarificationOption[] {
  if (alignment.aligned) return []
  const intent = intentText.slice(0, 80).trim()
  if (alignment.reason === 'PLAN_MISMATCH' && alignment.firstStepSummary) {
    return [
      { id: 'use_plan', label: `Use this plan: ${alignment.firstStepSummary.slice(0, 50)}…`, intentText: alignment.firstStepSummary },
      { id: 'replan', label: `Replan for: ${intent}`, intentText: intentText },
      { id: 'clarify', label: 'I want something else (describe)', intentText: '' },
    ]
  }
  if (alignment.reason === 'AMBIGUOUS_INTENT') {
    return [
      { id: 'content', label: 'Write or draft something (content)', intentText: 'Write or draft content for me' },
      { id: 'actions', label: 'Do something on the web (e.g. form, post)', intentText: 'Do a task on a website or app' },
      { id: 'research', label: 'Research or look something up', intentText: 'Research and summarize' },
    ]
  }
  if (alignment.reason === 'MISSING_CONTEXT') {
    return [
      { id: 'task', label: 'I have a specific task', intentText: '' },
      { id: 'question', label: 'I have a question', intentText: '' },
      { id: 'describe', label: 'Describe in my own words', intentText: '' },
    ]
  }
  return [{ id: 'replan', label: `Replan: ${intent || 'my request'}`, intentText: intentText || 'Continue' }]
}
