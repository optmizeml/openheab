/**
 * ExecutionOS v2.6 — AHA banner. 5–8 words. Human, non-technical.
 */

import { describe, it, expect } from 'vitest'
import { getAhaBanner } from '@/lib/aha/banner-copy'

describe('aha-banner', () => {
  it('billing_profile returns payment recorded line', () => {
    const line = getAhaBanner({
      billing_profile: true,
      drift_status: 'aligned',
      policy: 'proceed',
      reliance_level: 'verify',
    })
    expect(line).toBe('Payment recorded. Access is confirmed.')
    expect(line.split(/\s+/).length).toBeGreaterThanOrEqual(5)
    expect(line.split(/\s+/).length).toBeLessThanOrEqual(8)
  })

  it('drift diverged returns systems disagree', () => {
    const line = getAhaBanner({
      billing_profile: false,
      drift_status: 'diverged',
      policy: 'reconcile',
      reliance_level: 'verify',
    })
    expect(line).toBe('Systems disagree. Reconciliation is required.')
  })

  it('aligned and stable returns all systems agree', () => {
    const line = getAhaBanner({
      billing_profile: false,
      drift_status: 'aligned',
      policy: 'proceed',
      reliance_level: 'verify',
    })
    expect(line).toBe('All systems agree on outcome.')
  })

  it('reliance trusted returns stable across systems', () => {
    const line = getAhaBanner({
      billing_profile: false,
      drift_status: 'aligned',
      policy: 'proceed',
      reliance_level: 'trusted',
    })
    expect(line).toBe('Stable across all systems now.')
  })

  it('every line is 5–8 words', () => {
    const cases = [
      { billing_profile: true, drift_status: 'aligned', policy: 'proceed', reliance_level: 'verify' },
      { billing_profile: false, drift_status: 'diverged', policy: 'reconcile', reliance_level: 'verify' },
      { billing_profile: false, drift_status: 'aligned', policy: 'proceed', reliance_level: 'trusted' },
    ]
    cases.forEach((c) => {
      const line = getAhaBanner(c)
      const words = line.split(/\s+/)
      expect(words.length).toBeGreaterThanOrEqual(5)
      expect(words.length).toBeLessThanOrEqual(8)
    })
  })
})
