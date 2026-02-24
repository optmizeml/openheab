/**
 * Outcome predictor: deterministic next-state descriptions, <= 140 chars.
 */

import { describe, it, expect } from 'vitest'
import { predictOutcome } from '@/lib/explanation/outcome-predictor'

const MAX_LEN = 140

const minimalState = (finality: 'soft' | 'firm' | 'irreversible') =>
  ({
    subject: { type: 'ticket', fingerprint: 'fp1' },
    state: 'done',
    finality,
    assumed: false,
    reliance: 'none' as const,
    authority_stage: 'advisory' as const,
    effective_at: new Date().toISOString(),
    proof: {},
    canonical: finality !== 'soft',
    truth_source: 'authoritative' as const,
  })

describe('outcome-predictor', () => {
  it('soft finality returns statement about both systems', () => {
    const s = predictOutcome(minimalState('soft'), 'skipped_by_contract')
    expect(s).toContain('finalize')
    expect(s).toContain('both systems')
    expect(s.length).toBeLessThanOrEqual(MAX_LEN)
  })

  it('firm finality returns recorded statement', () => {
    const s = predictOutcome(minimalState('firm'), 'blocked_guardian')
    expect(s).toContain('recorded')
    expect(s.length).toBeLessThanOrEqual(MAX_LEN)
  })

  it('irreversible returns permanently finalized', () => {
    const s = predictOutcome(minimalState('irreversible'), 'skipped_by_contract')
    expect(s).toContain('permanently')
    expect(s.length).toBeLessThanOrEqual(MAX_LEN)
  })

  it('needs_reauth returns reconnect message', () => {
    const s = predictOutcome(null, 'needs_reauth')
    expect(s).toContain('reconnect')
    expect(s.length).toBeLessThanOrEqual(MAX_LEN)
  })

  it('queued returns attempt shortly', () => {
    const s = predictOutcome(null, 'queued')
    expect(s).toContain('shortly')
    expect(s.length).toBeLessThanOrEqual(MAX_LEN)
  })

  it('retry returns retry safely', () => {
    const s = predictOutcome(null, 'retry')
    expect(s).toContain('retry')
    expect(s.length).toBeLessThanOrEqual(MAX_LEN)
  })

  it('no_plan returns no change needed', () => {
    const s = predictOutcome(null, 'no_plan')
    expect(s).toContain('No change')
    expect(s.length).toBeLessThanOrEqual(MAX_LEN)
  })

  it('allowed_full with soft state returns finalize after both systems', () => {
    const s = predictOutcome(minimalState('soft'), 'allowed_full')
    expect(s).toContain('finalize')
    expect(s.length).toBeLessThanOrEqual(MAX_LEN)
  })

  it('all outputs under 140 chars and no AI wording', () => {
    const decisions = ['skipped_by_contract', 'blocked_guardian', 'enqueued', 'no_plan', 'manual_login_required', 'needs_reauth', 'retry']
    for (const d of decisions) {
      const s = predictOutcome(minimalState('firm'), d)
      expect(s.length).toBeLessThanOrEqual(MAX_LEN)
      expect(s).not.toMatch(/AI|automated|workflow|agent|task/i)
    }
  })
})
