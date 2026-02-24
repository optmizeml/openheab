/**
 * ExecutionOS v2.5 — Deep-link resume token. Deterministic validation.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { signResumeToken, verifyResumeToken, buildResumeUrl } from '@/lib/resume/resume-token'

describe('deep-link-token-valid', () => {
  beforeEach(() => {
    vi.stubEnv('RESUME_TOKEN_SECRET', 'test-secret')
  })

  it('signResumeToken produces token string', () => {
    const token = signResumeToken({
      subject_hash: 'h1',
      subject_type: 'web_tab',
      subject_fingerprint: 'fp1',
      intended_action: 'all_safe',
    })
    expect(typeof token).toBe('string')
    expect(token.length).toBeGreaterThan(0)
  })

  it('verifyResumeToken returns payload for valid token', () => {
    const token = signResumeToken({
      subject_hash: 'h1',
      subject_type: 'web_tab',
      subject_fingerprint: 'fp1',
      intended_action: 'all_safe',
    })
    const payload = verifyResumeToken(token)
    expect(payload).not.toBeNull()
    expect(payload?.subject_hash).toBe('h1')
    expect(payload?.subject_type).toBe('web_tab')
    expect(payload?.subject_fingerprint).toBe('fp1')
    expect(payload?.intended_action).toBe('all_safe')
  })

  it('verifyResumeToken returns null for tampered token', () => {
    const token = signResumeToken({
      subject_hash: 'h1',
      subject_type: 'web_tab',
      subject_fingerprint: 'fp1',
      intended_action: 'all_safe',
    })
    const tampered = token.slice(0, -2) + 'xx'
    expect(verifyResumeToken(tampered)).toBeNull()
  })

  it('buildResumeUrl includes executionos://resume and token', () => {
    const token = 'abc'
    const url = buildResumeUrl(token)
    expect(url).toContain('executionos://resume')
    expect(url).toContain('token=abc')
  })

  it('payload does not contain org id', () => {
    const token = signResumeToken({
      subject_hash: 'h1',
      subject_type: 'web_tab',
      subject_fingerprint: 'fp1',
      intended_action: 'all_safe',
    })
    const payload = verifyResumeToken(token)
    const str = JSON.stringify(payload)
    expect(str).not.toMatch(/organization_id|org_id/)
  })
})
