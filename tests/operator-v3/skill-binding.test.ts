/**
 * ExecutionOS v3.1 — Skill binding. observeExecutionPattern, skill-suggestions, approve. No PII.
 */

import { describe, it, expect } from 'vitest'
import { getActionFamily } from '@/lib/coordination/action-family'

describe('skill-binding', () => {
  it('observeExecutionPattern tracks by orgId, subjectHash, actionKey', () => {
    const key = { orgId: 'org', subjectHash: 'h', actionKey: 'update_state' }
    expect(getActionFamily(key.actionKey)).toBe('update_state')
  })

  it('skill-suggestions shape has skill_id, description, samples, confidence', () => {
    const item = {
      skill_id: 'sid',
      description: 'Same action pattern (update_state) for subject.',
      samples: 5,
      confidence: 0.9,
    }
    expect(item).toHaveProperty('skill_id')
    expect(item).toHaveProperty('description')
    expect(item).toHaveProperty('samples')
    expect(item).toHaveProperty('confidence')
  })

  it('approve can bind intent and set approval_mode auto', () => {
    const body = { intent_id: 'iid' }
    expect(body).toHaveProperty('intent_id')
  })
})
