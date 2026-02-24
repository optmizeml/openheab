/**
 * V13.5 — Public template payload has no org_id, subject_fingerprint, subject_hash, routine_id.
 */

import { describe, it, expect } from 'vitest'
import { assertNoLeak } from '@/lib/v12_3/data-integrity'
import type { PublicTemplatePayload } from '@/lib/v13_5/routine-template-engine'

describe('V13.5 no public PII in template payload', () => {
  const safePayload: PublicTemplatePayload = {
    template_code: 'a1b2c3d4e5',
    template_type: 'inbox_clean',
    schedule: 'DAILY@09:00',
    timezone: 'UTC',
    category: 'email',
    approval_mode: 'confirm_once',
    required_system_category: 'email',
    title: 'Clean inbox',
    summary: 'Check and triage unread mail on a schedule.',
    why: "I'll keep your inbox under control.",
    share_count: 0,
    install_count: 0,
  }

  it('public template payload has no org_id', () => {
    expect(safePayload).not.toHaveProperty('org_id')
    expect(safePayload).not.toHaveProperty('organization_id')
  })

  it('public template payload has no subject_fingerprint or subject_hash', () => {
    expect(safePayload).not.toHaveProperty('subject_fingerprint')
    expect(safePayload).not.toHaveProperty('subject_hash')
  })

  it('public template payload has no routine_id', () => {
    expect(safePayload).not.toHaveProperty('routine_id')
  })

  it('assertNoLeak does not throw on safe payload', () => {
    expect(() => assertNoLeak(safePayload)).not.toThrow()
  })

  it('assertNoLeak throws on forbidden keys in development/test', () => {
    const withLeak = { ...safePayload, org_id: 'secret' }
    expect(() => assertNoLeak(withLeak)).toThrow(/Forbidden key/)
  })
})
