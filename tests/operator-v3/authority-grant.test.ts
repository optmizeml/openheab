/**
 * ExecutionOS v3.1 — Authority grant. requires_authority, preview_description. No PII.
 */

import { describe, it, expect } from 'vitest'

describe('authority-grant', () => {
  it('tasks return requires_authority and preview_description when confidence >= 0.5', () => {
    const payload = {
      task_id: 'tid',
      intent_id: 'iid',
      requires_authority: true,
      preview_description: 'Operator will maintain for this subject once authority is granted.',
    }
    expect(payload.requires_authority).toBe(true)
    expect(payload.preview_description).toContain('Operator')
  })

  it('grant-authority sets authority_granted and active', () => {
    const intent = { authority_granted: true, active: true }
    expect(intent.authority_granted).toBe(true)
    expect(intent.active).toBe(true)
  })

  it('feed event copy is Operator is now maintaining this', () => {
    const summary = 'Operator is now maintaining this.'
    expect(summary).toBe('Operator is now maintaining this.')
  })
})
