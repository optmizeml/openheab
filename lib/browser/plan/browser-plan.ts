/**
 * Browser plan builder: task description → BrowserStep3[] for real tasks
 * (forms, login, checkout, post, research, scrape, upload, schedule).
 * When introspection is provided, uses real selectors from the page; otherwise heuristic placeholders.
 */

import type { BrowserStep3, RobustSelector } from '@/lib/executeos/operators/browser-operator-3'
import type { PageIntrospection, IntrospectionForm, IntrospectionCTA } from './page-introspection'

export type BrowserPlanIntent =
  | 'research'
  | 'fill_form'
  | 'login'
  | 'checkout'
  | 'post_social'
  | 'scrape'
  | 'upload'
  | 'schedule'
  | 'navigate'

export interface BrowserPlanContext {
  goalIntent?: string
  initialUrl?: string
  /** When present, steps use selectors derived from page introspection instead of placeholders */
  introspection?: PageIntrospection | null
}

const INTENT_PATTERNS: { intent: BrowserPlanIntent; pattern: RegExp }[] = [
  { intent: 'post_social', pattern: /post\s+(on|to)\s+(linkedin|twitter|facebook|instagram|tiktok|social)/i },
  { intent: 'fill_form', pattern: /fill\s+(out\s+)?(the\s+)?(form|application)|apply\s+(for|to)|application\s+form|form\s+at/i },
  { intent: 'checkout', pattern: /checkout|pay\s+(for|with)|buy\s+|order\s+|purchase/i },
  { intent: 'login', pattern: /log\s*in|sign\s*in|authenticate/i },
  { intent: 'schedule', pattern: /book\s+(an?\s+)?(appointment|meeting|slot|flight|hotel)|schedule|reserve|appointment\s+for/i },
  { intent: 'upload', pattern: /upload|attach|submit\s+(a\s+)?file/i },
  { intent: 'scrape', pattern: /scrape|extract\s+data|gather\s+from\s+(the\s+)?web/i },
  { intent: 'research', pattern: /research|find\s+(out|information)|look\s+up|search\s+for/i },
]

function detectIntent(taskDescription: string): BrowserPlanIntent {
  const lower = taskDescription.toLowerCase()
  for (const { intent, pattern } of INTENT_PATTERNS) {
    if (pattern.test(lower)) return intent
  }
  if (/https?:\/\//i.test(taskDescription) || /\b(go to|open|navigate)\b/i.test(lower)) return 'navigate'
  return 'research'
}

function extractFirstUrl(text: string): string | null {
  const m = text.match(/(https?:\/\/[^\s]+)/i) || text.match(/(www\.[^\s]+)/i)
  if (m) {
    let u = m[1]
    if (!u.startsWith('http')) u = `https://${u}`
    try {
      new URL(u)
      return u
    } catch {
      return null
    }
  }
  return null
}

function stepId(prefix: string, i: number): string {
  return `${prefix}_${i}`
}

function selectorFromCss(css: string): RobustSelector {
  return { css } as RobustSelector
}

/**
 * Build a browser execution plan from a task description and optional context.
 * When context.introspection is provided, steps use selectors derived from the page.
 * Always appends final screenshot and encourages proof (finalUrl + dom).
 */
export function buildBrowserPlan(
  taskDescription: string,
  context: BrowserPlanContext = {}
): BrowserStep3[] {
  const intent = detectIntent(taskDescription)
  const intro = context.introspection
  const url =
    intro?.url ??
    context.initialUrl ??
    extractFirstUrl(taskDescription) ??
    'https://www.google.com'
  const steps: BrowserStep3[] = []
  let idx = 0

  steps.push({
    id: stepId('nav', ++idx),
    type: 'navigate',
    url,
  })
  steps.push({
    id: stepId('wait', ++idx),
    type: 'wait',
    timeout: 3000,
  })

  switch (intent) {
    case 'login':
      if (intro?.loginIndicators?.emailSelector && intro.loginIndicators.passwordSelector && intro.loginIndicators.submitSelector) {
        steps.push({ id: stepId('type', ++idx), type: 'type', selector: selectorFromCss(intro.loginIndicators.emailSelector), value: '[USER_EMAIL]', requiresApproval: true })
        steps.push({ id: stepId('type', ++idx), type: 'type', selector: selectorFromCss(intro.loginIndicators.passwordSelector), value: '[USER_PASSWORD]', requiresApproval: true })
        steps.push({ id: stepId('click', ++idx), type: 'click', selector: selectorFromCss(intro.loginIndicators.submitSelector) })
      } else {
        steps.push(
          { id: stepId('type', ++idx), type: 'type', selector: { placeholder: 'email', name: 'email' } as RobustSelector, value: '[USER_EMAIL]', requiresApproval: true, humanTakeover: !intro },
          { id: stepId('type', ++idx), type: 'type', selector: { placeholder: 'password', name: 'password' } as RobustSelector, value: '[USER_PASSWORD]', requiresApproval: true, humanTakeover: !intro },
          { id: stepId('click', ++idx), type: 'click', selector: { text: 'Sign in', role: 'button' } as RobustSelector, humanTakeover: !intro }
        )
      }
      break
    case 'fill_form':
      if (intro?.forms?.[0]) {
        const form = intro.forms[0] as IntrospectionForm
        const fillValue: Record<string, string> = {}
        for (const f of form.fields) fillValue[f.selector] = `[${f.name}]`
        if (Object.keys(fillValue).length) steps.push({ id: stepId('fill', ++idx), type: 'fill', value: fillValue, requiresApproval: true })
        if (form.submitButton) steps.push({ id: stepId('click', ++idx), type: 'click', selector: selectorFromCss(form.submitButton.selector) })
        else steps.push({ id: stepId('click', ++idx), type: 'click', selector: { text: 'Submit', role: 'button' } as RobustSelector })
      } else {
        steps.push(
          { id: stepId('fill', ++idx), type: 'fill', value: { '[FORM_FIELDS]': 'From task description' }, requiresApproval: true, humanTakeover: !intro },
          { id: stepId('click', ++idx), type: 'click', selector: { text: 'Submit', role: 'button' } as RobustSelector, humanTakeover: !intro }
        )
      }
      break
    case 'checkout':
      steps.push(
        { id: stepId('click', ++idx), type: 'click', selector: { text: 'Checkout', role: 'link' } as RobustSelector },
        { id: stepId('wait', ++idx), type: 'wait', timeout: 2000 },
        { id: stepId('fill', ++idx), type: 'fill', value: { '[CHECKOUT_FIELDS]': 'Address, payment' }, requiresApproval: true },
        { id: stepId('click', ++idx), type: 'click', selector: { text: 'Place order', role: 'button' } as RobustSelector }
      )
      break
    case 'post_social':
      steps.push(
        { id: stepId('click', ++idx), type: 'click', selector: { text: 'Post', role: 'button' } as RobustSelector },
        { id: stepId('type', ++idx), type: 'type', selector: { role: 'textbox' } as RobustSelector, value: '[POST_CONTENT]', requiresApproval: true },
        { id: stepId('click', ++idx), type: 'click', selector: { text: 'Post', role: 'button' } as RobustSelector }
      )
      break
    case 'upload':
      steps.push(
        { id: stepId('upload', ++idx), type: 'upload', value: '[FILE_PATH]', requiresApproval: true },
        { id: stepId('click', ++idx), type: 'click', selector: { text: 'Submit', role: 'button' } as RobustSelector }
      )
      break
    case 'schedule':
      steps.push(
        { id: stepId('click', ++idx), type: 'click', selector: { text: 'Book', role: 'button' } as RobustSelector },
        { id: stepId('fill', ++idx), type: 'fill', value: { '[DATE_TIME]': 'From task' }, requiresApproval: true },
        { id: stepId('click', ++idx), type: 'click', selector: { text: 'Confirm', role: 'button' } as RobustSelector }
      )
      break
    case 'scrape':
      steps.push(
        { id: stepId('extract', ++idx), type: 'extract', selector: { css: 'body' } as RobustSelector }
      )
      break
    case 'research':
    case 'navigate':
    default:
      steps.push(
        { id: stepId('extract', ++idx), type: 'extract', selector: { css: 'body' } as RobustSelector }
      )
      break
  }

  // Safe assertions: final screenshot and proof
  steps.push({
    id: stepId('screenshot', ++idx),
    type: 'screenshot',
  })
  steps.push({
    id: stepId('wait_final', ++idx),
    type: 'wait',
    timeout: 1000,
  })

  return steps
}
