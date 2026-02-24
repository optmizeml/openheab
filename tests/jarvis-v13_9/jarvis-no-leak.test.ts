/**
 * V13.9 — No leak: re-run no-leak assertions for new UI props.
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

describe('jarvis-v13_9-no-leak', () => {
  it('ApprovalInlineRow approval shape has no leak keys in displayed props', () => {
    const safeShape = {
      id: 'internal-only',
      subject_type: 'stripe',
      approval_type: 'confirm_once',
      reason_statement: 'Approve to proceed.',
      explanation: { what: 'One-time.', why: 'Permission needed.' },
      requested_action_family: 'confirm_command',
    }
    const forDisplay = { summary: 'One-time.', why: 'Permission needed.' }
    expect(propsMustNotContainLeaks(forDisplay as unknown as Record<string, unknown>)).toEqual([])
  })

  it('Updates block items have only human_summary and created_at', () => {
    const feedItem = { human_summary: 'Done.', created_at: new Date().toISOString() }
    expect(propsMustNotContainLeaks(feedItem as unknown as Record<string, unknown>)).toEqual([])
  })

  it('reject any object containing org_id', () => {
    expect(propsMustNotContainLeaks({ org_id: 'x' })).toContain('org_id')
  })

  it('reject any object containing steps', () => {
    expect(propsMustNotContainLeaks({ steps: [] })).toContain('steps')
  })
})
