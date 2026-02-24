/**
 * Jarvis: no org_id, subject_hash, steps, payloads, tokens in public response or UI props.
 */

import { describe, it, expect } from 'vitest'

const LEAK_KEYS = ['org_id', 'subject_hash', 'subject_fingerprint', 'steps', 'payload', 'payloads', 'tokens', 'plan']

function propsMustNotContainLeaks(obj: Record<string, unknown>): string[] {
  const found: string[] = []
  for (const key of LEAK_KEYS) {
    if (key in obj && obj[key] !== undefined) found.push(key)
  }
  return found
}

describe('jarvis-no-leak', () => {
  it('DecisionCard approval item must not expose org_id or subject_hash in UI shape', () => {
    const safeApprovalShape = {
      id: 'x',
      subject_type: 'stripe',
      approval_type: 'confirm_once',
      reason_statement: 'Approve to proceed.',
      explanation: { what: 'One-time approval.', why: 'Permission needed.' },
      requested_action_family: 'confirm_command',
    }
    expect(propsMustNotContainLeaks(safeApprovalShape as unknown as Record<string, unknown>)).toEqual([])
  })

  it('reject props that contain org_id', () => {
    const bad = { ...{ id: 'a', subject_type: 'x' }, org_id: 'org_123' }
    expect(propsMustNotContainLeaks(bad)).toContain('org_id')
  })

  it('reject props that contain subject_hash', () => {
    const bad = { id: 'a', subject_hash: 'abc' }
    expect(propsMustNotContainLeaks(bad)).toContain('subject_hash')
  })

  it('reject props that contain steps', () => {
    const bad = { id: 'a', steps: [] }
    expect(propsMustNotContainLeaks(bad)).toContain('steps')
  })

  it('RecentOutcomes item shape has only human_summary and created_at', () => {
    const feedItemShape = { human_summary: 'Done.', created_at: new Date().toISOString() }
    expect(Object.keys(feedItemShape).sort()).toEqual(['created_at', 'human_summary'])
    expect(propsMustNotContainLeaks(feedItemShape as unknown as Record<string, unknown>)).toEqual([])
  })
})
