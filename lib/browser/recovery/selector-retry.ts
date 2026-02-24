/**
 * Selector retry: fallback strategies when primary selector fails.
 * Strategies: (a) text-based query (b) role-based selector (c) nearest input/cta from introspection.
 * Always end with proof: finalUrl + screenshot + dom snapshot (caller responsibility).
 */

import type { PageIntrospection } from '@/lib/browser/plan/page-introspection'

export interface SelectorStrategy {
  type: 'text' | 'role' | 'introspection_cta' | 'introspection_input' | 'css'
  selector: string
  /** RobustSelector-compatible shape for browser-operator-3 */
  robust?: { text?: string; role?: string; css?: string; label?: string }
}

/**
 * Build fallback selector strategies for a failed step.
 * Order: text-based, role-based, then introspection-based (CTAs, form inputs).
 */
export function getSelectorRetryStrategies(
  step: { type?: string; selector?: { text?: string; role?: string; css?: string }; value?: string | Record<string, string> },
  introspection: PageIntrospection | null
): SelectorStrategy[] {
  const strategies: SelectorStrategy[] = []

  // (a) Text-based: use step selector text or step value
  const text = step.selector?.text ?? (typeof step.value === 'string' ? step.value : undefined)
  if (text) {
    strategies.push({
      type: 'text',
      selector: `text="${text}"`,
      robust: { text },
    })
  }

  // (b) Role-based: button, link, textbox
  const role = step.selector?.role ?? (step.type === 'click' ? 'button' : step.type === 'type' ? 'textbox' : undefined)
  if (role) {
    strategies.push({
      type: 'role',
      selector: `[role="${role}"]`,
      robust: { role },
    })
  }

  // (c) From introspection: CTAs and form inputs
  if (introspection) {
    if (introspection.ctas?.length) {
      for (const cta of introspection.ctas) {
        if (cta.selector) {
          strategies.push({
            type: 'introspection_cta',
            selector: cta.selector,
            robust: { text: cta.text, css: cta.selector },
          })
        }
      }
    }
    if (introspection.forms?.length) {
      for (const form of introspection.forms) {
        for (const field of form.fields || []) {
          if (field.selector) {
            strategies.push({
              type: 'introspection_input',
              selector: field.selector,
              robust: { css: field.selector, label: field.label },
            })
          }
        }
        if (form.submitButton?.selector) {
          strategies.push({
            type: 'introspection_cta',
            selector: form.submitButton.selector,
            robust: { text: form.submitButton.text, css: form.submitButton.selector },
          })
        }
      }
    }
  }

  if (step.selector?.css) {
    strategies.push({
      type: 'css',
      selector: step.selector.css,
      robust: { css: step.selector.css },
    })
  }

  return strategies
}

/**
 * Maximum number of retry strategies to try before escalating to human_takeover.
 */
export const SELECTOR_RETRY_MAX_STRATEGIES = 3
