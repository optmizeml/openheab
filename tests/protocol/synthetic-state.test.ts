/**
 * PROTOCOL — Synthetic state cannot pretend to be truth.
 * buildSyntheticState always produces truth_source='synthetic', canonical=false,
 * finality=soft, reliance=advisory, assumed=false.
 */

import { describe, it, expect } from 'vitest'
import { join } from 'path'

describe('Synthetic state truth semantics', () => {
  it('buildSyntheticState returns truth_source=synthetic and canonical=false', async () => {
    const { buildSyntheticState } = await import(join(process.cwd(), 'lib/protocol/respond.ts'))
    const state = buildSyntheticState({
      subject: { type: 'test', fingerprint: 'fp' },
      state: 'ok',
    })
    expect(state.truth_source).toBe('synthetic')
    expect(state.canonical).toBe(false)
    expect(state.finality).toBe('soft')
    expect(state.reliance).toBe('advisory')
    expect(state.assumed).toBe(false)
    expect(state.authority_stage).toBe('advisory')
  })

  it('buildSyntheticState cannot produce firm or irreversible', async () => {
    const { buildSyntheticState } = await import(join(process.cwd(), 'lib/protocol/respond.ts'))
    const state = buildSyntheticState({
      subject: { type: 'test', fingerprint: 'fp' },
      state: 'ok',
    })
    expect(state.finality).not.toBe('firm')
    expect(state.finality).not.toBe('irreversible')
    expect(state.finality).toBe('soft')
  })

  it('buildSyntheticState cannot produce must_rely or native', async () => {
    const { buildSyntheticState } = await import(join(process.cwd(), 'lib/protocol/respond.ts'))
    const state = buildSyntheticState({
      subject: { type: 'test', fingerprint: 'fp' },
      state: 'ok',
    })
    expect(state.reliance).not.toBe('must_rely')
    expect(state.reliance).toBe('advisory')
    expect(state.authority_stage).not.toBe('native')
    expect(state.authority_stage).toBe('advisory')
  })

  it('buildState (deprecated) delegates to buildSyntheticState and is synthetic', async () => {
    const { buildState } = await import(join(process.cwd(), 'lib/protocol/respond.ts'))
    const state = buildState({
      subject: { type: 'x', fingerprint: 'y' },
      state: 'ack',
      canonical: true, // must be ignored
      finality: 'firm', // must be ignored
    })
    expect(state.truth_source).toBe('synthetic')
    expect(state.canonical).toBe(false)
    expect(state.finality).toBe('soft')
  })

  it('isCanonicalAllowed rejects synthetic', async () => {
    const { isCanonicalAllowed } = await import(join(process.cwd(), 'lib/standard/state-primitive.ts'))
    expect(isCanonicalAllowed('synthetic', 'firm', true)).toBe(false)
    expect(isCanonicalAllowed('synthetic', 'irreversible', true)).toBe(false)
  })

  it('isCanonicalAllowed requires execution event and firm+ for settled', async () => {
    const { isCanonicalAllowed } = await import(join(process.cwd(), 'lib/standard/state-primitive.ts'))
    expect(isCanonicalAllowed('settled', 'firm', true)).toBe(true)
    expect(isCanonicalAllowed('settled', 'irreversible', true)).toBe(true)
    expect(isCanonicalAllowed('settled', 'firm', false)).toBe(false)
    expect(isCanonicalAllowed('settled', 'soft', true)).toBe(false)
  })
})
