/**
 * V5.1 — Approval type microcopy; summary ≤80, why ≤120, next ≤120.
 */

import { describe, it, expect } from 'vitest'
import { getApprovalMicrocopy } from '@/lib/operator/approval-microcopy'

describe('approval-microcopy', () => {
  it('destructive_step has calm copy', () => {
    const c = getApprovalMicrocopy('destructive_step', '')
    expect(c.summary.length).toBeLessThanOrEqual(80)
    expect(c.why.length).toBeLessThanOrEqual(120)
    expect(c.next.length).toBeLessThanOrEqual(120)
    expect(c.summary).toContain('permanently')
  })

  it('connect_provider says Sign in required', () => {
    const c = getApprovalMicrocopy('connect_provider', '')
    expect(c.summary).toContain('Sign in')
    expect(c.why).toContain('paired device')
  })

  it('upgrade_required says Limit reached', () => {
    const c = getApprovalMicrocopy('upgrade_required', '')
    expect(c.summary).toContain('Limit')
  })

  it('fallback truncates reason_statement to 80 for summary', () => {
    const c = getApprovalMicrocopy('unknown_type', 'a'.repeat(100))
    expect(c.summary.length).toBeLessThanOrEqual(80)
  })
})
