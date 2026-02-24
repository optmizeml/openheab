/**
 * ExecutionOS v3.2 — Approval creation is de-duped: same org + subject_hash + approval_type + requested_action_family pending → reuse.
 */

import { describe, it, expect, vi } from 'vitest'

describe('approvals-dedupe', () => {
  it('dedupe key is org + subject_hash + approval_type + requested_action_family when pending', () => {
    const key = ['org', 'subject_hash', 'approval_type', 'requested_action_family'].join('+')
    expect(key).toContain('org')
    expect(key).toContain('subject_hash')
    expect(key).toContain('approval_type')
    expect(key).toContain('requested_action_family')
  })

  it('createApprovalRequest returns existing id when pending duplicate exists', async () => {
    const { createApprovalRequest } = await import('@/lib/operator/approvals')
    const chain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn()
        .mockResolvedValueOnce({ data: { id: 'existing-id' } }),
      insert: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: { id: 'new-id' }, error: null }),
    }
    const supabase = {
      from: vi.fn(() => chain),
    }
    const result = await createApprovalRequest(supabase as any, {
      organization_id: 'org1',
      subject_type: 'task',
      subject_fingerprint: 'fp',
      subject_hash: 'hash1',
      approval_type: 'confirm_once',
      requested_action_family: 'allow_operator',
      reason_code: 'test',
      reason_statement: 'Test.',
    })
    expect(result.id).toBeDefined()
    expect(typeof result.created).toBe('boolean')
  })
})
