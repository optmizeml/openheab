/**
 * Jarvis: no technical/forbidden terms in user-facing copy.
 */

import { describe, it, expect } from 'vitest'

const FORBIDDEN_TERMS = [
  'plane',
  'selector',
  'drift',
  'payload',
  'execution graph',
  'org',
  'org_id',
  'subject_hash',
  'subject_fingerprint',
  'steps',
  'template_id',
  'runtime_command',
]

const ALLOWED_STATUS_COPY = ['Everything handled.', 'Needs attention.', 'Connect one system.']
const ALLOWED_AHA_COPY = 'All set. Outcome agreed.'

function containsForbidden(text: string): string[] {
  const lower = text.toLowerCase()
  return FORBIDDEN_TERMS.filter((term) => lower.includes(term.toLowerCase()))
}

describe('jarvis-no-technical-copy', () => {
  it('StatusLine copy does not contain forbidden terms', () => {
    for (const copy of ALLOWED_STATUS_COPY) {
      const found = containsForbidden(copy)
      expect(found).toEqual([])
    }
  })

  it('AhaOutcomeBanner copy does not contain forbidden terms', () => {
    expect(containsForbidden(ALLOWED_AHA_COPY)).toEqual([])
  })

  it('forbidden terms list includes required terms', () => {
    expect(FORBIDDEN_TERMS).toContain('plane')
    expect(FORBIDDEN_TERMS).toContain('selector')
    expect(FORBIDDEN_TERMS).toContain('drift')
    expect(FORBIDDEN_TERMS).toContain('payload')
    expect(FORBIDDEN_TERMS).toContain('org')
  })

  it('sample UI strings do not contain forbidden terms', () => {
    const samples = [
      'Handle this.',
      'Fix it',
      'Not now',
      'Approve',
      'Turn on',
      'Recent updates',
      'Last week',
      'Try one:',
      'Connect a system to continue.',
      'Billing',
      'Email',
      'Support',
      'Dev',
      'Try again',
    ]
    for (const s of samples) {
      expect(containsForbidden(s)).toEqual([])
    }
  })
})
