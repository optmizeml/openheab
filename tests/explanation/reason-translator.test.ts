/**
 * Reason translator: deterministic statements, no AI wording, <= 140 chars.
 */

import { describe, it, expect } from 'vitest'
import { translateReason, getReasonExplanation, feedStatusToReasonCode } from '@/lib/explanation/reason-translator'

const MAX_LEN = 140

describe('reason-translator', () => {
  it('returns statement for skipped_by_contract', () => {
    const s = translateReason('skipped_by_contract')
    expect(s).toContain('cannot be changed')
    expect(s).toContain('finalized')
    expect(s.length).toBeLessThanOrEqual(MAX_LEN)
    expect(s).not.toMatch(/\b(?:AI|automated|workflow|agent|task)\b/i)
  })

  it('returns statement for blocked_guardian', () => {
    const s = translateReason('blocked_guardian')
    expect(s).toContain('paused')
    expect(s).toContain('safety')
    expect(s.length).toBeLessThanOrEqual(MAX_LEN)
  })

  it('returns statement for blocked_by_scope', () => {
    const s = translateReason('blocked_by_scope')
    expect(s).toContain('permission')
    expect(s.length).toBeLessThanOrEqual(MAX_LEN)
  })

  it('returns statement for manual_login_required', () => {
    const s = translateReason('manual_login_required')
    expect(s).toContain('login')
    expect(s.length).toBeLessThanOrEqual(MAX_LEN)
  })

  it('returns statement for blocked_budget', () => {
    const s = translateReason('blocked_budget')
    expect(s).toContain('paused')
    expect(s).not.toMatch(/\b(?:AI|automated|workflow|agent)\b/i)
    expect(s.length).toBeLessThanOrEqual(MAX_LEN)
  })

  it('returns statement for blocked_circuit_open', () => {
    const s = translateReason('blocked_circuit_open')
    expect(s).toContain('connection')
    expect(s).toContain('paused')
    expect(s.length).toBeLessThanOrEqual(MAX_LEN)
  })

  it('getReasonExplanation returns reason_code and reason_statement', () => {
    const out = getReasonExplanation('blocked_guardian', 'EXECUTION_DISABLED')
    expect(out.reason_code).toBe('EXECUTION_DISABLED')
    expect(out.reason_statement).toBe(translateReason('blocked_guardian', 'EXECUTION_DISABLED'))
  })

  it('feedStatusToReasonCode maps status to code', () => {
    expect(feedStatusToReasonCode('pending')).toBe('queued')
    expect(feedStatusToReasonCode('executed')).toBe('enqueued')
    expect(feedStatusToReasonCode('blocked')).toBe('blocked_guardian')
    expect(feedStatusToReasonCode('skipped')).toBe('skipped_by_contract')
    expect(feedStatusToReasonCode('failed')).toBe('retry')
    expect(feedStatusToReasonCode('info')).toBeNull()
  })

  it('all known codes produce deterministic output under 140 chars', () => {
    const codes = [
      'skipped_by_contract',
      'blocked_guardian',
      'blocked_by_scope',
      'manual_login_required',
      'blocked_budget',
      'blocked_circuit_open',
      'blocked_safe_mode',
      'allowed_full',
      'allowed_non_destructive',
      'enqueued',
      'no_plan',
      'needs_reauth',
      'retry',
      'tab_context_mismatch',
      'irreversible',
      'assumed',
      'must_rely',
    ]
    for (const code of codes) {
      const s = translateReason(code)
      expect(s.length).toBeLessThanOrEqual(MAX_LEN)
      expect(s).not.toMatch(/\b(?:AI|automated|workflow|agent|task)\b/i)
      expect(translateReason(code)).toBe(s)
    }
  })
})
