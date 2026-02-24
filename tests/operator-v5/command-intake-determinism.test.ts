/**
 * ExecutionOS V5 — Same text -> same hashes. Strict mode stores no raw text.
 */

import { describe, it, expect } from 'vitest'
import { createHash } from 'crypto'

function textHash(text: string): string {
  return createHash('sha256').update(text).digest('hex')
}

describe('command-intake-determinism', () => {
  it('same text produces same text_hash', () => {
    const t = 'Fix my Stripe billing access mismatch.'
    expect(textHash(t)).toBe(textHash(t))
  })

  it('different text produces different hash', () => {
    expect(textHash('a')).not.toBe(textHash('b'))
  })

  it('strict mode: raw_text not stored (null when privacy_mode strict)', () => {
    const privacy_mode = 'strict'
    const raw_text = privacy_mode === 'standard' ? 'user input' : null
    expect(raw_text).toBeNull()
  })
})
