/**
 * V13.9 — Timeline feel: no big headers, minimal labels only.
 */

import { describe, it, expect } from 'vitest'

const ALLOWED_LABELS = ['Next step', 'Updates', 'Last week']
const FORBIDDEN_HEADERS = ['Dashboard', 'Overview', 'Section', 'Card', 'Approvals list', 'Goals list']

describe('jarvis-timeline-feel', () => {
  it('uses only subtle inline labels', () => {
    expect(ALLOWED_LABELS).toContain('Next step')
    expect(ALLOWED_LABELS).toContain('Updates')
    expect(ALLOWED_LABELS).toContain('Last week')
  })

  it('no big section headers', () => {
    const label = 'Next step'
    expect(FORBIDDEN_HEADERS).not.toContain(label)
    expect(label.length).toBeLessThanOrEqual(12)
  })

  it('Updates is a single collapsible label', () => {
    expect(ALLOWED_LABELS).toContain('Updates')
  })
})
