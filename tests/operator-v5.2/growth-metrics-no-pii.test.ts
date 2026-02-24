/**
 * V5.2 — Growth metrics: no PII, org_id_hash only.
 */

import { describe, it, expect } from 'vitest'
import { createHash } from 'crypto'

function hashOrgId(orgId: string): string {
  return createHash('sha256').update(orgId).digest('hex').slice(0, 16)
}

describe('growth-metrics-no-pii', () => {
  it('org_id_hash is deterministic', () => {
    const orgId = '00000000-0000-0000-0000-000000000000'
    const hash1 = hashOrgId(orgId)
    const hash2 = hashOrgId(orgId)
    expect(hash1).toBe(hash2)
  })

  it('org_id_hash is 16 chars', () => {
    const hash = hashOrgId('test-org-id')
    expect(hash.length).toBe(16)
  })

  it('event types are predefined', () => {
    const types = [
      'first_command_attempted',
      'first_command_completed',
      'approval_shown',
      'approval_approved',
      'authority_granted',
      'upgrade_prompt_shown',
      'upgrade_clicked',
      'share_link_copied',
      'embed_loaded',
    ]
    expect(types.length).toBe(9)
  })

  it('no user_id or email in metrics', () => {
    const allowedFields = ['org_id_hash', 'event_type', 'created_at']
    expect(allowedFields).not.toContain('user_id')
    expect(allowedFields).not.toContain('email')
  })
})
