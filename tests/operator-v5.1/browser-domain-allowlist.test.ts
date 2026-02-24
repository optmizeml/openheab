/**
 * V5.1 — Browser tasks: domain allowlist per system; step limit max 15.
 */

import { describe, it, expect } from 'vitest'
import {
  BROWSER_STEP_LIMIT_MAX,
  isDomainAllowedForSystem,
  getAllowedSystems,
} from '@/lib/sidecar/browser-domain-allowlist'

describe('browser-domain-allowlist', () => {
  it('step limit max is 15', () => {
    expect(BROWSER_STEP_LIMIT_MAX).toBe(15)
  })

  it('stripe is allowed system', () => {
    expect(isDomainAllowedForSystem('stripe')).toBe(true)
    expect(isDomainAllowedForSystem('stripe', 'dashboard.stripe.com')).toBe(true)
  })

  it('unknown system is not allowed', () => {
    expect(isDomainAllowedForSystem('unknown_system')).toBe(false)
  })

  it('getAllowedSystems returns list', () => {
    const systems = getAllowedSystems()
    expect(systems).toContain('stripe')
    expect(systems).toContain('github')
  })
})
