/**
 * ExecutionOS v3 — Deterministic evaluation. Same input → same compiled intent.
 */

import { describe, it, expect } from 'vitest'
import { compileTaskToIntent } from '@/lib/intents/compiler'

describe('deterministic-evaluation', () => {
  it('same text produces same inferred_intent_type and subject_candidates', () => {
    const text = 'executionos://ref/SAME123'
    const a = compileTaskToIntent(text)
    const b = compileTaskToIntent(text)
    expect(a.inferred_intent_type).toBe(b.inferred_intent_type)
    expect(a.subject_candidates.length).toBe(b.subject_candidates.length)
    if (a.subject_candidates.length > 0 && b.subject_candidates.length > 0) {
      expect(a.subject_candidates[0]!.subject_hash).toBe(b.subject_candidates[0]!.subject_hash)
    }
  })

  it('subject_hash is deterministic from type + fingerprint', () => {
    const a = compileTaskToIntent('https://x.com/api/public/clearing/EV1')
    const b = compileTaskToIntent('https://y.com/api/public/clearing/EV1')
    expect(a.subject_candidates[0]!.subject_hash).toBe(b.subject_candidates[0]!.subject_hash)
  })
})
