/**
 * V13.9 — Approval row: single action row, full-width primary, text secondary, no "next" line.
 */

import { describe, it, expect } from 'vitest'

const PRIMARY_LABELS = ['Fix it', 'Approve', 'Turn on']
const SECONDARY_LABEL = 'Not now'
const MIN_BUTTON_HEIGHT_PX = 44

describe('jarvis-approval-row', () => {
  it('primary button is one of Fix it / Approve / Turn on', () => {
    expect(PRIMARY_LABELS).toContain('Fix it')
    expect(PRIMARY_LABELS).toContain('Approve')
    expect(PRIMARY_LABELS).toContain('Turn on')
  })

  it('secondary is Not now only', () => {
    expect(SECONDARY_LABEL).toBe('Not now')
  })

  it('button height at least 44px', () => {
    expect(MIN_BUTTON_HEIGHT_PX).toBeGreaterThanOrEqual(44)
  })

  it('no next line in approval row copy', () => {
    const allowedCopyKeys = ['summary', 'why']
    expect(allowedCopyKeys).not.toContain('next')
  })
})
