/**
 * CODC — No org IDs exposed
 */

import { describe, it, expect } from 'vitest'
import { computeSubjectHash, computeOrgIdHash } from '@/lib/coordination/subject-hash'

describe('coordination/privacy', () => {
  it('subject hash does not contain PII', () => {
    const hash = computeSubjectHash('ticket', 'fp-abc123')
    // Hash should be hex, not contain original values
    expect(hash).toMatch(/^[a-f0-9]{64}$/)
    expect(hash).not.toContain('ticket')
    expect(hash).not.toContain('fp-abc123')
  })

  it('org ID hash does not contain org ID', () => {
    const orgId = '550e8400-e29b-41d4-a716-446655440000'
    const hash = computeOrgIdHash(orgId)
    expect(hash).toMatch(/^[a-f0-9]{64}$/)
    expect(hash).not.toContain('550e8400')
    expect(hash).not.toContain('e29b-41d4')
  })

  it('same org ID produces same hash', () => {
    const orgId = 'org-123'
    const hash1 = computeOrgIdHash(orgId)
    const hash2 = computeOrgIdHash(orgId)
    expect(hash1).toBe(hash2)
  })

  it('different org IDs produce different hashes', () => {
    const hash1 = computeOrgIdHash('org-1')
    const hash2 = computeOrgIdHash('org-2')
    expect(hash1).not.toBe(hash2)
  })
})
