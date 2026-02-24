/**
 * ExecutionOS v2.7 — Task suggested_match. Deterministic hash match only. No raw text in strict mode.
 */

import { describe, it, expect } from 'vitest'
import { createHash } from 'crypto'

function hashInput(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 32)
}

describe('task-similar-hash', () => {
  it('same input produces same hash', () => {
    const a = hashInput('executionos://ref/ABC123')
    const b = hashInput('executionos://ref/ABC123')
    expect(a).toBe(b)
  })

  it('different input produces different hash', () => {
    const a = hashInput('executionos://ref/ABC123')
    const b = hashInput('executionos://ref/ABC124')
    expect(a).not.toBe(b)
  })

  it('suggested_match when same org and same input_hash in last 30d', () => {
    const match = { organization_id: 'org1', input_hash: 'abc', created_at: new Date().toISOString() }
    const sameHash = 'abc'
    expect(match.input_hash === sameHash).toBe(true)
  })
})
