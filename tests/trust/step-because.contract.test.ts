/**
 * Step "because" microcopy: contract test — line derived from intent + step title, no PII.
 */

import { describe, it, expect } from 'vitest'
import { buildStepBecauseLine } from '@/lib/executeos/step-because'

describe('Step because microcopy', () => {
  it('builds "Because: <intent> → <step>" when both provided', () => {
    const line = buildStepBecauseLine('Find a website and fill the form', 'Open website and submit')
    expect(line).toContain('Because:')
    expect(line).toContain('Find a website')
    expect(line).toContain('Open website')
    expect(line).not.toMatch(/@|token|password|secret|api[_-]?key/i)
  })

  it('builds "Because: <step>" when only step title provided', () => {
    const line = buildStepBecauseLine(null, 'Send email to the team')
    expect(line).toBe('Because: Send email to the team')
    expect(line).not.toMatch(/@|token|password|secret/i)
  })

  it('redacts PII from intent', () => {
    const line = buildStepBecauseLine('Send email to john@example.com', 'Send email')
    expect(line).toContain('Because:')
    expect(line).not.toMatch(/john@example\.com/)
    expect(line).toContain('[redacted]')
  })

  it('returns empty string when both missing', () => {
    expect(buildStepBecauseLine(null, null)).toBe('')
    expect(buildStepBecauseLine('', '')).toBe('')
  })
})
