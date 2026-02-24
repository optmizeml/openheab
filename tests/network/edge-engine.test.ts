/**
 * Network edge engine: computeNetworkStrength rules
 */

import { describe, it, expect, vi } from 'vitest'
import { computeNetworkStrength } from '@/lib/network/edge-engine'

describe('computeNetworkStrength', () => {
  it('returns weak when <3 irreversible', () => {
    expect(computeNetworkStrength({ irreversible_count: 0, reliance_count: 0, must_rely_count: 0 })).toBe('weak')
    expect(computeNetworkStrength({ irreversible_count: 2, reliance_count: 5, must_rely_count: 0 })).toBe('weak')
  })

  it('returns active when >=3 irreversible', () => {
    expect(computeNetworkStrength({ irreversible_count: 3, reliance_count: 0, must_rely_count: 0 })).toBe('active')
    expect(computeNetworkStrength({ irreversible_count: 7, reliance_count: 0, must_rely_count: 0 })).toBe('active')
  })

  it('returns dependent when >=8 irreversible AND reliance>0', () => {
    expect(computeNetworkStrength({ irreversible_count: 8, reliance_count: 1, must_rely_count: 0 })).toBe('dependent')
    expect(computeNetworkStrength({ irreversible_count: 10, reliance_count: 5, must_rely_count: 0 })).toBe('dependent')
  })

  it('returns critical when >=20 irreversible OR must_rely>=3', () => {
    expect(computeNetworkStrength({ irreversible_count: 20, reliance_count: 0, must_rely_count: 0 })).toBe('critical')
    expect(computeNetworkStrength({ irreversible_count: 5, reliance_count: 0, must_rely_count: 3 })).toBe('critical')
  })
})
