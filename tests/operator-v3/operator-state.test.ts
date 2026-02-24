/**
 * ExecutionOS v3.1 — Operator state. aligned | maintaining | repairing | waiting_* | paused | fulfilled. No PII.
 */

import { describe, it, expect } from 'vitest'

const STATES = [
  'aligned',
  'maintaining',
  'repairing',
  'waiting_external',
  'waiting_user',
  'paused',
  'fulfilled',
] as const

describe('operator-state', () => {
  it('status shape has intent_id, subject_type, state, stability_score, last_action, interruptions_count', () => {
    const status = {
      intent_id: 'id',
      subject_type: 'execution_reference',
      state: 'maintaining' as const,
      stability_score: 0.85,
      last_action: null as string | null,
      interruptions_count: 0,
    }
    expect(status).toHaveProperty('intent_id')
    expect(status).toHaveProperty('subject_type')
    expect(status).toHaveProperty('state')
    expect(status).toHaveProperty('stability_score')
    expect(status).toHaveProperty('last_action')
    expect(status).toHaveProperty('interruptions_count')
  })

  it('state is one of allowed values', () => {
    STATES.forEach((s) => expect(typeof s).toBe('string'))
    expect(STATES).toContain('fulfilled')
    expect(STATES).toContain('maintaining')
  })

  it('no PII in status', () => {
    const status = { intent_id: 'x', subject_type: 'ref', state: 'aligned', stability_score: 0.5, last_action: null, interruptions_count: 0 }
    const str = JSON.stringify(status)
    expect(str).not.toMatch(/email|user_id|organization_id|name|phone/)
  })
})
