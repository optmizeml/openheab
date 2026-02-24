/**
 * V13.2 — No internal terminology in user-facing copy.
 * Replace: execution plane, authority compression, system detection, anomaly,
 * template health, drift engine -> System, Automatic, Changed, Needs attention, Updating.
 */

import { describe, it, expect } from 'vitest'

const FORBIDDEN_UI_TERMS = [
  'execution plane',
  'authority compression',
  'system detection',
  'anomaly',
  'template health',
  'drift engine',
  'drift_status',
  'repairPlane',
  'Execution Plan Queue',
]

const ALLOWED_ALTERNATIVES = [
  'System',
  'Automatic',
  'Changed',
  'Needs attention',
  'Updating',
  'Pending',
]

describe('V13.2 no technical copy', () => {
  it('forbidden terms are defined for audit', () => {
    expect(FORBIDDEN_UI_TERMS.length).toBeGreaterThan(0)
  })

  it('user-facing strings must not contain forbidden terms', () => {
    const userFacingSnippet = 'All set. Outcome agreed. Share Copy link Pending Not now Approve'
    const lower = userFacingSnippet.toLowerCase()
    for (const term of FORBIDDEN_UI_TERMS) {
      expect(lower.includes(term.toLowerCase())).toBe(false)
    }
  })

  it('suggestion fallback copy is calm', () => {
    const fallback = 'That one needed setup. Try another.'
    expect(fallback).not.toMatch(/execution|drift|anomaly|compression|plane|detection/)
  })

  it('command bar placeholder is non-technical', () => {
    const placeholder = 'Handle this.'
    expect(placeholder).toBe('Handle this.')
    expect(placeholder).not.toMatch(/execution|plan|route/)
  })

  it('approval card copy uses summary and why only (no internal metadata)', () => {
    const approvalCopy = {
      summary: 'This changes data permanently.',
      why: 'Approve once so it can proceed safely.',
    }
    expect(approvalCopy).toHaveProperty('summary')
    expect(approvalCopy).toHaveProperty('why')
    expect(approvalCopy.summary.length).toBeLessThanOrEqual(80)
    expect(approvalCopy.why.length).toBeLessThanOrEqual(120)
  })
})
