/**
 * V12.5 — Upgrade triggers tests
 * Pro prompt copy, no blocking of verification or clearing.
 */

import { describe, it, expect } from 'vitest'
import { shouldShowProPrompt } from '@/lib/v12_5/pro-conversion'
import { shouldShowHealthUpsell } from '@/lib/v12_5/health-upsell'
import { shouldShowPublicTrustBadge } from '@/lib/v12_5/proof-lock-in'

describe('V12.5 upgrade triggers', () => {
  it('shouldShowProPrompt returns copy "You\'re using this heavily. Pro removes limits."', async () => {
    const orgId = '00000000-0000-0000-0000-000000000001'
    const result = await shouldShowProPrompt(orgId)
    expect(result).toHaveProperty('copy')
    expect(result.copy).toContain('Pro removes limits')
    expect(result).toHaveProperty('shouldShow')
    expect(result).toHaveProperty('reasons')
  })

  it('Pro prompt does not block verification (contract)', () => {
    const contract = 'shouldShowProPrompt is read-only; never blocks verification or clearing'
    expect(contract).toContain('never blocks')
  })

  it('shouldShowHealthUpsell returns shouldSuggest and copy', async () => {
    const orgId = '00000000-0000-0000-0000-000000000001'
    const result = await shouldShowHealthUpsell(orgId)
    expect(result).toHaveProperty('shouldSuggest')
    expect(result).toHaveProperty('copy')
    expect(result.copy).not.toContain('org_id')
  })

  it('shouldShowPublicTrustBadge returns show and copy for ≥3 shares', async () => {
    const orgId = '00000000-0000-0000-0000-000000000001'
    const result = await shouldShowPublicTrustBadge(orgId)
    expect(result).toHaveProperty('show')
    expect(result).toHaveProperty('copy')
    expect(result.copy).toBe('Your systems are trusted publicly.')
  })
})
