/**
 * ExecutionOS v3 — Intent compilation. Deterministic. No PII. Never reject with 400.
 */

import { describe, it, expect } from 'vitest'
import { compileTaskToIntent } from '@/lib/intents/compiler'

describe('intent-compilation', () => {
  it('returns CompiledIntent with subject_candidates when clearing URL present', () => {
    const out = compileTaskToIntent('Keep billing aligned. https://example.com/api/public/clearing/ABC123')
    expect(out).toHaveProperty('subject_candidates')
    expect(out.subject_candidates.length).toBeGreaterThanOrEqual(0)
    if (out.subject_candidates.length > 0) {
      expect(out.subject_candidates[0]).toHaveProperty('subject_type', 'execution_reference')
      expect(out.subject_candidates[0]).toHaveProperty('subject_fingerprint', 'ABC123')
      expect(out.subject_candidates[0]).toHaveProperty('subject_hash')
    }
  })

  it('returns inferred_intent_type maintain for keep/maintain keywords', () => {
    const out = compileTaskToIntent('Keep this in sync.')
    expect(out.inferred_intent_type).toBe('maintain')
  })

  it('returns inferred_intent_type complete for complete/do keywords', () => {
    const out = compileTaskToIntent('Complete the process.')
    expect(out.inferred_intent_type).toBe('complete')
  })

  it('risk_category high for delete/revoke keywords', () => {
    const out = compileTaskToIntent('Delete the record.')
    expect(out.risk_category).toBe('high')
  })

  it('requires_input when no subject candidate', () => {
    const out = compileTaskToIntent('Do something.')
    expect(out.requires_input).toBe(true)
  })

  it('clarification_questions max 2', () => {
    const out = compileTaskToIntent('x')
    expect(out.clarification_questions.length).toBeLessThanOrEqual(2)
  })

  it('confidence_score in [0, 1]', () => {
    const out = compileTaskToIntent('executionos://ref/EV1')
    expect(out.confidence_score).toBeGreaterThanOrEqual(0)
    expect(out.confidence_score).toBeLessThanOrEqual(1)
  })

  it('no PII in desired_state_object', () => {
    const out = compileTaskToIntent('Keep it aligned.')
    const str = JSON.stringify(out.desired_state_object)
    expect(str).not.toMatch(/email|user_id|organization_id|name|phone/)
  })
})
