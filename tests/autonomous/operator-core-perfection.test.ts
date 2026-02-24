/**
 * Operator Core Perfection Pass — tests
 * Verification independence, progress guarantee, reverify fallback, case runner behavior.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  getIndependenceClassForSourceType,
  hasRequiredIndependenceClasses,
  getFallbackSecondClass,
  type IndependenceClass,
} from '../../lib/autonomous/verification-independence'
import { isOutcomeConfirmed } from '../../lib/autonomous/verification-engine'
import { shouldSwitchStrategy } from '../../lib/autonomous/action-engine'
import type { ActionPlan } from '../../lib/autonomous/types'
import { normalizeDomainToAuthFamily, getRelatedDomainsForAuthFamily } from '../../lib/autonomous/access-engine'

describe('Operator Core Perfection: Verification Independence', () => {
  it('document_proof maps to artifact independence class (not ui_state)', () => {
    expect(getIndependenceClassForSourceType('document_proof')).toBe('artifact')
    expect(getIndependenceClassForSourceType('interface_state')).toBe('ui_state')
    expect(getIndependenceClassForSourceType('email_received')).toBe('out_of_band_message')
    expect(getIndependenceClassForSourceType('future_state_check')).toBe('time_delayed_recheck')
  })

  it('confirmed requires ≥2 sources from ≥2 distinct independence classes', () => {
    expect(isOutcomeConfirmed('confirmed', 2, 1)).toBe(false)
    expect(isOutcomeConfirmed('confirmed', 2, 2)).toBe(true)
    expect(isOutcomeConfirmed('confirmed', 3, 2)).toBe(true)
    expect(isOutcomeConfirmed('uncertain', 2, 2)).toBe(false)
  })

  it('hasRequiredIndependenceClasses: two ui_state only fails', () => {
    const passing = [
      { sourceType: 'interface_state' as const },
      { sourceType: 'confirmation_message' as const },
    ]
    expect(hasRequiredIndependenceClasses(passing, 2)).toBe(false)
  })

  it('hasRequiredIndependenceClasses: ui_state + artifact passes', () => {
    const passing = [
      { sourceType: 'interface_state' as const },
      { sourceType: 'document_proof' as const },
    ]
    expect(hasRequiredIndependenceClasses(passing, 2)).toBe(true)
  })

  it('getFallbackSecondClass returns time_delayed_recheck when only ui_state exists', () => {
    const onlyUi = [{ sourceType: 'interface_state' }]
    expect(getFallbackSecondClass(onlyUi)).toBe('time_delayed_recheck')
    const twoClasses = [
      { sourceType: 'interface_state' },
      { sourceType: 'document_proof' },
    ]
    expect(getFallbackSecondClass(twoClasses)).toBe(null)
  })
})

describe('Operator Core Perfection: Progress Guarantee', () => {
  const basePlan: ActionPlan = {
    id: 'p1',
    runId: 'r1',
    goal: 'Cancel subscription',
    expectedStateChange: {},
    reversible: true,
    strategies: [],
    verificationMethods: [],
    fallbackTree: [],
    progressSignals: [],
    maxHops: 5,
    createdAt: new Date(),
    updatedAt: new Date(),
  }

  it('shouldSwitchStrategy returns true when hopsWithoutProgress >= maxHops', () => {
    expect(shouldSwitchStrategy(basePlan, [], 4)).toBe(false)
    expect(shouldSwitchStrategy(basePlan, [], 5)).toBe(true)
    expect(shouldSwitchStrategy(basePlan, ['direct_navigation'], 5)).toBe(true)
  })

  it('shouldSwitchStrategy respects custom maxHops', () => {
    const plan = { ...basePlan, maxHops: 3 }
    expect(shouldSwitchStrategy(plan, [], 3)).toBe(true)
    expect(shouldSwitchStrategy(plan, [], 2)).toBe(false)
  })
})

describe('Operator Core Perfection: Access engine auth families', () => {
  it('normalizeDomainToAuthFamily maps known SSO domains', () => {
    expect(normalizeDomainToAuthFamily('accounts.google.com')).toBe('google')
    expect(normalizeDomainToAuthFamily('login.microsoftonline.com')).toBe('microsoft')
    expect(normalizeDomainToAuthFamily('mail.google.com')).toBe('google')
  })

  it('getRelatedDomainsForAuthFamily returns related domains', () => {
    expect(getRelatedDomainsForAuthFamily('google')).toContain('accounts.google.com')
    expect(getRelatedDomainsForAuthFamily('unknown')).toEqual([])
  })
})
