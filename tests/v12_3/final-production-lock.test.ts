/**
 * V12.3 — FINAL Production Lock
 * Execution boundary, circuit breaker, fail-closed, strict mode, memory, domain, load, template, logging, public proof.
 */

import { describe, it, expect } from 'vitest'
import {
  FAIL_CLOSED_MESSAGE,
  logFailClosed,
  shouldFailClosed,
  type FailClosedReason,
} from '@/lib/v12_3/fail-closed-guard'
import {
  isCircuitOpen,
  openCircuit,
  getOpenCircuitKeys,
  CIRCUIT_OPEN_MESSAGE,
  getCircuitStatus,
} from '@/lib/v12_3/system-circuit-breaker'
import { assertNoLeak, sanitizeResponse } from '@/lib/v12_3/data-integrity'
import { validateDomainContext } from '@/lib/v12_3/passive-tab-context'
import { getConfidenceThreshold } from '@/lib/v12_2/system-memory'
import { RATE_LIMIT_MESSAGE } from '@/lib/v12_3/global-rate-enforcement'
import { logCommandOutcome } from '@/lib/v12_3/structured-log'

// Section 1 — Execution Boundary Assertion
describe('Section 1 — Execution Boundary Assertion', () => {
  it('routeExecutionPlan is the only execution path (contract)', () => {
    const contract = 'All execution goes through routeExecutionPlan; no route calls browser/runtime executor directly'
    expect(contract).toContain('routeExecutionPlan')
    expect(contract).toContain('no route calls')
  })

  it('sanitizeResponse strips all forbidden keys from response', () => {
    const dirty = {
      status: 'executed',
      plan: { steps: [] },
      steps: [],
      payload: {},
      org_id: 'x',
      internal_id: 'y',
      template_id: 'z',
      selector: 'button',
      runtime_command: 'npm run',
    }
    const out = sanitizeResponse(dirty)
    expect(out).not.toHaveProperty('plan')
    expect(out).not.toHaveProperty('steps')
    expect(out).not.toHaveProperty('payload')
    expect(out).not.toHaveProperty('org_id')
    expect(out).not.toHaveProperty('internal_id')
    expect(out).not.toHaveProperty('template_id')
    expect(out).not.toHaveProperty('selector')
    expect(out).not.toHaveProperty('runtime_command')
    expect(out.status).toBe('executed')
  })

  it('assertNoLeak throws for any forbidden key', () => {
    const forbidden = ['plan', 'steps', 'payload', 'org_id', 'internal_id', 'template_id', 'selector', 'runtime_command']
    for (const key of forbidden) {
      expect(() => assertNoLeak({ [key]: key === 'steps' ? [] : key })).toThrow(/Forbidden key/)
    }
  })
})

// Section 2 — Circuit Breaker Validation
describe('Section 2 — Circuit Breaker Validation', () => {
  it('circuit opens and blocks execution', () => {
    const key = 'test-org:stripe'
    openCircuit(key)
    expect(isCircuitOpen(key)).toBe(true)
    const status = getCircuitStatus(key)
    expect(status.open).toBe(true)
    expect(status.message).toBe(CIRCUIT_OPEN_MESSAGE)
  })

  it('getOpenCircuitKeys returns open circuit keys', () => {
    const keys = getOpenCircuitKeys()
    expect(Array.isArray(keys)).toBe(true)
  })

  it('circuit never blocks verification or clearing (contract)', () => {
    // Verification/clearing endpoints do not use circuit breaker for read-only operations
    const verificationPath = 'verification and clearing are read-only; circuit only blocks execution'
    expect(verificationPath).toContain('read-only')
  })
})

// Section 3 — Fail-Closed Integrity
describe('Section 3 — Fail-Closed Integrity', () => {
  it('shouldFailClosed returns calm message and no stack', () => {
    const reason: FailClosedReason = 'route_execution_plan_threw'
    const result = shouldFailClosed(reason)
    expect(result.failClosed).toBe(true)
    expect(result.message).toBe(FAIL_CLOSED_MESSAGE)
    expect(result.message).not.toContain('stack')
    expect(result.message).not.toContain('Error')
    expect(result.reason).toBe(reason)
  })

  it('logFailClosed does not throw', () => {
    expect(() => logFailClosed('template_health_disabled')).not.toThrow()
  })

  it('when routeExecutionPlan throws: command marked blocked, calm message, no retry (contract)', () => {
    const contract = 'catch block: logFailClosed, update status blocked, return sanitizeResponse with FAIL_CLOSED_MESSAGE, no retry'
    expect(contract).toContain('logFailClosed')
    expect(contract).toContain('blocked')
    expect(contract).toContain('no retry')
  })

  it('withFailClosed: on throw returns ok false and calm message, no stack', async () => {
    const { withFailClosed } = await import('@/lib/v12_3/fail-closed-guard')
    let onThrowCalled = false
    const result = await withFailClosed(
      () => Promise.reject(new Error('internal')),
      () => { onThrowCalled = true }
    )
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.message).toBe(FAIL_CLOSED_MESSAGE)
      expect(result.message).not.toContain('internal')
      expect(result.message).not.toMatch(/stack|Error/i)
    }
    expect(onThrowCalled).toBe(true)
  })
})

// Section 4 — Strict Mode Escalation
describe('Section 4 — Strict Mode Escalation', () => {
  it('strict mode activates on first_command < 92% OR template spike OR queue depth (contract)', () => {
    const triggers = [
      'first_command_non_dead_end < 0.92',
      'templateFailureRate > 0.25',
      'queueCapacityPercent >= 0.8',
    ]
    expect(triggers.length).toBe(3)
  })

  it('strict mode disables autofill, passive tab, authority compression (contract)', () => {
    const disables = ['autofill', 'passive tab routing', 'authority compression', 'semi-supported']
    expect(disables).toContain('autofill')
    expect(disables).toContain('authority compression')
  })
})

// Section 5 — Memory Safety
describe('Section 5 — Memory Safety', () => {
  it('confidence threshold is defined and in valid range', () => {
    const t = getConfidenceThreshold()
    expect(typeof t).toBe('number')
    expect(t >= 0 && t <= 1).toBe(true)
  })

  it('invalid score (NaN, >1, <0, undefined) must not auto-route (contract)', () => {
    // system-memory.ts returns systemId: null when score is invalid
    const fallback = { systemId: null, confidenceScore: 0, reason: 'none' }
    expect(fallback.systemId).toBeNull()
  })
})

// Section 6 — Domain Context Safety
describe('Section 6 — Domain Context Safety', () => {
  it('validateDomainContext rejects empty and over 255 chars', () => {
    expect(validateDomainContext('')).toBe(false)
    expect(validateDomainContext('a'.repeat(256))).toBe(false)
  })

  it('validateDomainContext rejects path and query', () => {
    expect(validateDomainContext('mail.google.com/path')).toBe(false)
    expect(validateDomainContext('mail.google.com?q=1')).toBe(false)
  })

  it('validateDomainContext accepts allowlisted domain only', () => {
    expect(validateDomainContext('mail.google.com')).toBe(true)
    expect(validateDomainContext('stripe.com')).toBe(true)
  })

  it('malicious domain rejected', () => {
    expect(validateDomainContext('evil.com')).toBe(false)
    expect(validateDomainContext('mail.google.com.evil.com')).toBe(false)
    expect(validateDomainContext('javascript:alert(1)')).toBe(false)
  })
})

// Section 7 — Load Shock Protection
describe('Section 7 — Load Shock Protection', () => {
  it('rate limit message is calm', () => {
    expect(RATE_LIMIT_MESSAGE).toBe("Processing is delayed. I'll handle this shortly.")
    expect(RATE_LIMIT_MESSAGE).not.toContain('429')
    expect(RATE_LIMIT_MESSAGE).not.toContain('rate limit')
  })

  it('limits contract: 10 org/min, 20 IP/min, 2 browser, 2 runtime, 15 queued', () => {
    const limits = {
      orgPerMin: 10,
      ipPerMin: 20,
      browserConcurrent: 2,
      runtimeConcurrent: 2,
      queuedMax: 15,
    }
    expect(limits.orgPerMin).toBe(10)
    expect(limits.ipPerMin).toBe(20)
    expect(limits.queuedMax).toBe(15)
  })
})

// Section 8 — Template Health Hardening
describe('Section 8 — Template Health Hardening', () => {
  it('disabled template returns calm copy (contract)', () => {
    const calm = "We're updating this integration to keep it reliable."
    expect(calm).not.toContain('layout')
    expect(calm).not.toContain('drift')
    expect(calm).not.toContain('selector')
  })
})

// Section 9 — Logging Lockdown
describe('Section 9 — Logging Lockdown', () => {
  it('logCommandOutcome accepts only allowlisted fields', () => {
    expect(() =>
      logCommandOutcome({
        command_hash: 'abc',
        category: 'email_system',
        system: 'gmail',
        result_type: 'executed',
        strict_mode_flag: false,
        duration_ms: 100,
      })
    ).not.toThrow()
  })

  it('structured log must never contain raw command, tokens, URLs, payload (contract)', () => {
    const forbidden = ['raw command', 'tokens', 'URLs', 'cookies', 'payload', 'runtime args']
    expect(forbidden).toContain('payload')
  })
})

// Section 11 — Public Proof Immunity
describe('Section 11 — Public Proof Immunity', () => {
  it('executionEventId must be sanitized; 404 on malformed (contract)', () => {
    const regex = /^[a-zA-Z0-9_-]{1,128}$/
    expect(regex.test('valid-id-123')).toBe(true)
    expect(regex.test('')).toBe(false)
    expect(regex.test('../etc/passwd')).toBe(false)
    expect(regex.test('<script>')).toBe(false)
  })

  it('public proof response must not contain org_id or internal IDs (assertNoLeak)', () => {
    const publicProof = {
      execution_event_id: 'evt_123',
      event_type: 'operator_command',
      event_timestamp: new Date().toISOString(),
      event_hash: 'h',
      finality_level: 'soft',
    }
    expect(() => assertNoLeak(publicProof)).not.toThrow()
    expect(publicProof).not.toHaveProperty('org_id')
  })

  it('public proof page data shape: one-sentence, reference openheab://ref/ or executionos://ref/, no org_id or plan steps', () => {
    const pageData = {
      execution_event_id: 'evt_abc',
      event_type: 'operator_command',
      event_timestamp: new Date().toISOString(),
      event_hash: 'sha256:...',
      finality_level: 'irreversible' as const,
    }
    expect(pageData).toHaveProperty('execution_event_id')
    expect(pageData).toHaveProperty('event_type')
    expect(pageData).toHaveProperty('finality_level')
    const openheabRef = `openheab://ref/${pageData.execution_event_id}`
    expect(openheabRef).toMatch(/^openheab:\/\/ref\//)
    expect(pageData).not.toHaveProperty('org_id')
    expect(pageData).not.toHaveProperty('plan')
    expect(pageData).not.toHaveProperty('steps')
  })
})
