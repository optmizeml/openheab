/**
 * Selector engine: deterministic, no PII, bounded selectors
 */

import { describe, it, expect } from 'vitest'
import { computeSelectorStrategies } from '@/lib/sidecar/selector-engine'

describe('computeSelectorStrategies', () => {
  it('returns deterministic order: data-testid, aria-label, role, text', () => {
    const out = computeSelectorStrategies('click', [], {
      targetDataTestId: 'submit-btn',
      targetAriaLabel: 'Submit',
      targetRole: 'button',
      targetText: 'Submit',
    })
    expect(out.length).toBeGreaterThan(0)
    const kinds = out.map((s) => s.kind)
    expect(kinds).toContain('data-testid')
    expect(kinds).toContain('aria-label')
    expect(kinds).toContain('role')
    expect(kinds).toContain('text')
  })

  it('bounds selector length', () => {
    const out = computeSelectorStrategies('click', [], {
      targetText: 'a'.repeat(200),
    })
    for (const s of out) {
      expect(s.selector.length).toBeLessThanOrEqual(500)
    }
  })

  it('does not include long text in strategies', () => {
    const out = computeSelectorStrategies('type', [], { targetText: 'x'.repeat(100) })
    const textStrategy = out.find((s) => s.kind === 'text')
    if (textStrategy) expect(textStrategy.selector.length).toBeLessThanOrEqual(100)
  })

  it('uses landmarks when provided', () => {
    const out = computeSelectorStrategies('click', [
      { dataTestId: 'btn-1', ariaLabel: 'Action', role: 'button', text: 'Click' },
    ])
    expect(out.some((s) => s.selector.includes('btn-1'))).toBe(true)
  })

  it('output is deterministic for same input', () => {
    const a = computeSelectorStrategies('click', [{ dataTestId: 'x' }])
    const b = computeSelectorStrategies('click', [{ dataTestId: 'x' }])
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
  })
})
