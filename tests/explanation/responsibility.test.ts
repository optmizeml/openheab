/**
 * Responsibility attribution: user | external_system | executionos | shared_agreement.
 */

import { describe, it, expect } from 'vitest'
import { determineResponsibility } from '@/lib/explanation/responsibility'

const canonicalFirmState = {
  subject: { type: 'ticket', fingerprint: 'fp1' },
  state: 'done',
  finality: 'firm' as const,
  assumed: false,
  reliance: 'none' as const,
  authority_stage: 'advisory' as const,
  effective_at: new Date().toISOString(),
  proof: { execution_event_id: 'ev-1' },
  canonical: true,
  truth_source: 'authoritative' as const,
}

describe('responsibility', () => {
  it('manual login -> user', () => {
    expect(determineResponsibility('manual_login_required', undefined, null, true)).toBe('user')
    expect(determineResponsibility('manual_login_required')).toBe('user')
    expect(determineResponsibility(undefined, 'tab_context_mismatch')).toBe('user')
  })

  it('waiting confirmation / must_rely -> external_system', () => {
    expect(determineResponsibility('must_rely')).toBe('external_system')
    expect(
      determineResponsibility(undefined, undefined, {
        ...canonicalFirmState,
        reliance: 'must_rely',
      })
    ).toBe('external_system')
  })

  it('queued execution -> executionos', () => {
    expect(determineResponsibility('enqueued')).toBe('executionos')
    expect(determineResponsibility('queued')).toBe('executionos')
    expect(determineResponsibility('retry')).toBe('executionos')
  })

  it('finalized canonical -> shared_agreement', () => {
    expect(determineResponsibility(undefined, undefined, canonicalFirmState)).toBe('shared_agreement')
  })

  it('no_plan -> shared_agreement', () => {
    expect(determineResponsibility('no_plan')).toBe('shared_agreement')
  })

  it('blocked_by_scope -> user', () => {
    expect(determineResponsibility('blocked_by_scope')).toBe('user')
    expect(determineResponsibility(undefined, 'missing_scope_binding')).toBe('user')
  })

  it('blocked_guardian -> executionos', () => {
    expect(determineResponsibility('blocked_guardian')).toBe('executionos')
    expect(determineResponsibility(undefined, 'EXECUTION_DISABLED')).toBe('executionos')
  })

  it('needs_reauth -> user', () => {
    expect(determineResponsibility('needs_reauth')).toBe('user')
  })

  it('allowed_full -> executionos', () => {
    expect(determineResponsibility('allowed_full')).toBe('executionos')
    expect(determineResponsibility('allowed_non_destructive')).toBe('executionos')
  })

  it('assumed -> external_system', () => {
    expect(determineResponsibility('assumed')).toBe('external_system')
    expect(
      determineResponsibility(undefined, undefined, { ...canonicalFirmState, assumed: true })
    ).toBe('external_system')
  })
})
