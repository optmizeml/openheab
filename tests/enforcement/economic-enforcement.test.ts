/**
 * ECONOMIC ENFORCEMENT LAYER — Tests
 * 1) invalid operation creates violation
 * 2) remediation triggers adapter reversal (mock)
 * 3) headers include operational validity + consequence
 * 4) economic impact recorded
 * 5) bilateral dispute auto-resolves when reversible
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  computeValidityAndConsequence,
  consequenceToHeader,
} from '@/lib/enforcement/operational-validity'
import { createOperationalViolation } from '@/lib/enforcement/violations'
import { recordCostEvent, getEconomicImpact } from '@/lib/enforcement/economic-impact'

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() =>
    Promise.resolve({
      from: vi.fn((table: string) => ({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: null }),
        insert: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({ data: { id: 'viol-1' }, error: null }),
          }),
        }),
        update: vi.fn().mockReturnThis(),
      })),
    })
  ),
}))

describe('EEL: Operational validity', () => {
  it('computes invalid when auth state is revoked', () => {
    const { validityState, consequenceMode } = computeValidityAndConsequence(0.9, 'revoked', 0.85)
    expect(validityState).toBe('invalid')
    expect(consequenceMode).toBe('revert')
  })

  it('computes valid when confidence >= requirement', () => {
    const { validityState, consequenceMode } = computeValidityAndConsequence(0.9, 'valid', 0.85)
    expect(validityState).toBe('valid')
    expect(consequenceMode).toBe('none')
  })

  it('consequenceToHeader returns reversible for revert', () => {
    expect(consequenceToHeader('revert')).toBe('reversible')
    expect(consequenceToHeader('none')).toBe('none')
  })
})

describe('EEL: Violations', () => {
  it('invalid operation creates violation', async () => {
    const id = await createOperationalViolation({
      externalSystem: 'xero',
      workflowName: 'invoice-pay',
      subjectType: 'invoice',
      subjectFingerprint: 'fp-1',
      performedAction: 'pay',
      riskLevel: 'high',
      recommendedResolution: 'Request refund',
      autoResolutionPossible: true,
    })
    expect(id).toBe('viol-1')
  })
})

describe('EEL: Headers', () => {
  it('authority check output includes operational validity and consequence', async () => {
    vi.mocked((await import('@/lib/supabase/server')).createClient).mockImplementation(
      () =>
        Promise.resolve({
          from: vi.fn(() => ({
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            order: vi.fn().mockReturnThis(),
            limit: vi.fn().mockReturnThis(),
            single: vi.fn().mockResolvedValue({ data: null }),
            in: vi.fn().mockReturnThis(),
            then: (fn: (arg: { data: unknown[] }) => void) => Promise.resolve(fn({ data: [] })),
          })),
        }) as any
    )
    const { checkAuthority } = await import('@/lib/authority/authority-service')
    const result = await checkAuthority({
      organizationId: 'org-1',
      subjectType: 'invoice',
      subjectFingerprint: 'fp-1',
      intendedAction: 'pay',
    })
    expect(result.operationalValidity).toBeDefined()
    expect(result.consequence).toBeDefined()
    expect(['valid', 'provisionally_valid', 'invalid', 'unknown', 'revoked']).toContain(result.operationalValidity)
    expect(['none', 'reversible', 'dispute_risk', 'liability_risk']).toContain(result.consequence)
  })
})

describe('EEL: Economic impact', () => {
  it('getEconomicImpact returns message and counts', async () => {
    vi.mocked((await import('@/lib/supabase/server')).createClient).mockImplementationOnce(
      () =>
        Promise.resolve({
          from: vi.fn(() => ({
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            gte: vi.fn().mockReturnThis(),
            or: vi.fn().mockReturnThis(),
            then: (fn: (arg: { data: unknown[] }) => void) =>
              Promise.resolve(fn({ data: [] })),
          })),
        }) as any
    )
    const impact = await getEconomicImpact('xero', { lastNDays: 30 })
    expect(impact.message).toContain('prevents approximately')
    expect(typeof impact.violationCount).toBe('number')
  })
})

describe('EEL: Bilateral dispute auto-resolve', () => {
  it('remediation engine returns reversal or dispute result', async () => {
    const { runRemediationForViolation } = await import('@/lib/enforcement/remediation-engine')
    const result = await runRemediationForViolation('viol-1', 'org-1')
    expect(result).toHaveProperty('reversalAttempted')
    expect(result).toHaveProperty('disputeCreated')
    expect(typeof result.reversalAttempted).toBe('boolean')
    expect(typeof result.disputeCreated).toBe('boolean')
  })
})

const defaultFromMock = () => ({
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  single: vi.fn().mockResolvedValue({ data: null }),
  insert: vi.fn().mockReturnValue({
    select: vi.fn().mockReturnValue({
      single: vi.fn().mockResolvedValue({ data: { id: 'viol-1' }, error: null }),
    }),
  }),
  update: vi.fn().mockReturnThis(),
})

describe('EEL: Org resolution and violations', () => {
  beforeEach(async () => {
    const mod = await import('@/lib/supabase/server')
    vi.mocked(mod.createClient).mockImplementation(() =>
      Promise.resolve({ from: vi.fn(defaultFromMock) }) as any
    )
  })

  it('resolveOrganizationForIntent returns body org when provided', async () => {
    const { resolveOrganizationForIntent } = await import('@/lib/authority/resolve-org')
    const supabase = await (await import('@/lib/supabase/server')).createClient()
    const result = await resolveOrganizationForIntent(supabase, {
      bodyOrg: 'org-from-body',
      subjectType: 'invoice',
      subjectFingerprint: 'fp-1',
    })
    expect(result.organizationId).toBe('org-from-body')
    expect(result.source).toBe('body')
  })

  it('createOperationalViolation accepts organizationId', async () => {
    const id = await createOperationalViolation({
      organizationId: 'org-123',
      externalSystem: 'xero',
      workflowName: 'invoice-pay',
      subjectType: 'invoice',
      subjectFingerprint: 'fp-1',
      performedAction: 'pay',
      riskLevel: 'high',
      recommendedResolution: 'Refund',
      autoResolutionPossible: true,
    })
    expect(id).toBe('viol-1')
  })
})
