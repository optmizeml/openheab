/**
 * V9 — Approval Copy Constraints Tests
 * Ensure all approval copy meets length constraints
 */

import { describe, it, expect } from 'vitest'
import { getApprovalMicrocopy } from '@/lib/operator/approval-microcopy'

describe('V9 Approval Copy Constraints', () => {
  it('summary is ≤80 chars', () => {
    const microcopy = getApprovalMicrocopy('confirm_once', 'Test approval')
    expect(microcopy.summary.length).toBeLessThanOrEqual(80)
  })
  
  it('why is ≤120 chars', () => {
    const microcopy = getApprovalMicrocopy('confirm_once', 'Test approval')
    expect(microcopy.why.length).toBeLessThanOrEqual(120)
  })
  
  it('next is ≤120 chars', () => {
    const microcopy = getApprovalMicrocopy('confirm_once', 'Test approval')
    expect(microcopy.next.length).toBeLessThanOrEqual(120)
  })
  
  it('truncates long explanations', () => {
    const longExplanation = {
      what: 'a'.repeat(100),
      why: 'b'.repeat(150),
      next: 'c'.repeat(150),
    }
    const microcopy = getApprovalMicrocopy('confirm_once', 'Test', longExplanation)
    
    expect(microcopy.summary.length).toBeLessThanOrEqual(80)
    expect(microcopy.why.length).toBeLessThanOrEqual(120)
    expect(microcopy.next.length).toBeLessThanOrEqual(120)
  })
  
  it('handles V9 approval types', () => {
    const types = ['clarify_command', 'pair_device', 'install_runtime_node']
    
    for (const type of types) {
      const microcopy = getApprovalMicrocopy(type, 'Test')
      expect(microcopy.summary.length).toBeLessThanOrEqual(80)
      expect(microcopy.why.length).toBeLessThanOrEqual(120)
      expect(microcopy.next.length).toBeLessThanOrEqual(120)
    }
  })
})
