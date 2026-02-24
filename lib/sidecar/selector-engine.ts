/**
 * MASS LAUNCH — Resilient selectors (landmarks + aria/data-testid/text)
 * Prefer aria-label, role, data-testid; fall back to bounded text; never full innerText.
 * Deterministic; no PII; bounded lengths.
 */

const MAX_TEXT_LENGTH = 80

export interface SelectorStrategy {
  kind: 'aria-label' | 'role' | 'data-testid' | 'text'
  selector: string
  confidence: number
}

export interface Landmark {
  id?: string
  role?: string
  ariaLabel?: string
  dataTestId?: string
  text?: string
  tagName?: string
}

/**
 * Compute resilient selector strategies for a target action (click/type/select).
 * Tries aria-label, role, data-testid, then bounded text match.
 * Output is deterministic and does not include long text (max 80 chars).
 */
export function computeSelectorStrategies(
  action: 'click' | 'type' | 'select',
  landmarks: Landmark[],
  options?: { targetText?: string; targetRole?: string; targetAriaLabel?: string; targetDataTestId?: string }
): SelectorStrategy[] {
  const out: SelectorStrategy[] = []
  const seen = new Set<string>()

  const push = (kind: SelectorStrategy['kind'], selector: string, confidence: number) => {
    const key = `${kind}:${selector}`
    if (seen.has(key)) return
    if (selector.length > 500) return
    seen.add(key)
    out.push({ kind, selector, confidence })
  }

  const text = (options?.targetText ?? '').slice(0, MAX_TEXT_LENGTH).trim()
  const role = (options?.targetRole ?? '').trim().toLowerCase()
  const ariaLabel = (options?.targetAriaLabel ?? '').slice(0, MAX_TEXT_LENGTH).trim()
  const dataTestId = (options?.targetDataTestId ?? '').slice(0, 120).trim()

  if (dataTestId) {
    push('data-testid', `[data-testid="${escapeAttr(dataTestId)}"]`, 0.95)
  }
  if (ariaLabel) {
    push('aria-label', `[aria-label="${escapeAttr(ariaLabel)}"]`, 0.9)
  }
  if (role) {
    push('role', role, 0.85)
  }
  if (text) {
    push('text', `text=${text}`, 0.7)
  }

  for (const lm of landmarks) {
    if (lm.dataTestId && lm.dataTestId.length <= 120) {
      push('data-testid', `[data-testid="${escapeAttr(lm.dataTestId)}"]`, 0.9)
    }
    if (lm.ariaLabel && lm.ariaLabel.length <= MAX_TEXT_LENGTH) {
      push('aria-label', `[aria-label="${escapeAttr(lm.ariaLabel)}"]`, 0.85)
    }
    if (lm.role) {
      push('role', lm.role.toLowerCase(), 0.8)
    }
    if (lm.text && lm.text.length <= MAX_TEXT_LENGTH) {
      push('text', `text=${lm.text.slice(0, MAX_TEXT_LENGTH)}`, 0.65)
    }
  }

  return out.slice(0, 10)
}

function escapeAttr(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ')
}
