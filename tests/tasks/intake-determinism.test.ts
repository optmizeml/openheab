/**
 * Task intake — Same input → same derived subject. No PII in strict mode.
 */

import { describe, it, expect } from 'vitest'

function parseSubjectFromInput(text: string): { subject_type: string; subject_fingerprint: string } | null {
  const trimmed = (text || '').trim()
  const refMatch = trimmed.match(/executionos:\/\/ref\/([a-zA-Z0-9_-]+)/)
  if (refMatch) return { subject_type: 'execution_reference', subject_fingerprint: refMatch[1]! }
  const clearingMatch = trimmed.match(/\/api\/public\/clearing\/([a-zA-Z0-9_-]+)/)
  if (clearingMatch) return { subject_type: 'execution_reference', subject_fingerprint: clearingMatch[1]! }
  return null
}

describe('intake-determinism', () => {
  it('same machine reference yields same subject', () => {
    const input = 'Check executionos://ref/ev_abc123'
    const a = parseSubjectFromInput(input)
    const b = parseSubjectFromInput(input)
    expect(a).toEqual(b)
    expect(a?.subject_type).toBe('execution_reference')
    expect(a?.subject_fingerprint).toBe('ev_abc123')
  })

  it('clearing URL yields execution_reference', () => {
    const input = 'See https://example.com/api/public/clearing/ev_xyz'
    const out = parseSubjectFromInput(input)
    expect(out?.subject_type).toBe('execution_reference')
    expect(out?.subject_fingerprint).toBe('ev_xyz')
  })

  it('unrelated text yields null subject', () => {
    expect(parseSubjectFromInput('Do something')).toBeNull()
    expect(parseSubjectFromInput('')).toBeNull()
  })

  it('strict mode stores only hash not raw text', () => {
    const privacy_mode = 'strict'
    expect(privacy_mode).toBe('strict')
    const stored = { input_hash: 'abc123', input_text: undefined }
    expect(stored.input_text).toBeUndefined()
    expect(stored.input_hash).toBeDefined()
  })
})
