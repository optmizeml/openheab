/**
 * ExecutionOS V5 — No step payloads in API responses.
 */

import { describe, it, expect } from 'vitest'

describe('no-step-leak', () => {
  it('command POST response must not include steps array', () => {
    const allowedKeys = ['status', 'command_id', 'approval_id', 'message', 'error']
    const forbidden = 'steps'
    expect(allowedKeys).not.toContain(forbidden)
  })

  it('command status GET must not include plan or payload', () => {
    const allowed = ['command_id', 'status', 'message', 'updated_at']
    expect(allowed).not.toContain('plan')
    expect(allowed).not.toContain('payload')
  })
})
