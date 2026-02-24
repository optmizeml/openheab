/**
 * Profile API contract tests.
 * Profile endpoints are fast and do not cause build-time DB issues (force-dynamic).
 */

import { describe, it, expect } from 'vitest'
import { DEFAULT_PROFILE, generatePosBrief } from '@/lib/profile/operational-profile'

describe('Profile API contracts', () => {
  it('DEFAULT_PROFILE has expected shape', () => {
    expect(DEFAULT_PROFILE).toHaveProperty('timezone')
    expect(DEFAULT_PROFILE).toHaveProperty('risk_tolerance')
    expect(DEFAULT_PROFILE).toHaveProperty('communication_style')
    expect(DEFAULT_PROFILE).toHaveProperty('priorities_ranked')
    expect(Array.isArray(DEFAULT_PROFILE.priorities_ranked)).toBe(true)
    expect(DEFAULT_PROFILE.priorities_ranked).toHaveLength(5)
  })

  it('generatePosBrief produces deterministic content', () => {
    const brief = generatePosBrief(DEFAULT_PROFILE)
    expect(typeof brief).toBe('string')
    expect(brief).toContain("How I'll handle work for you")
    expect(brief).toContain('AUTH / CONFIRM / UNSOLVABLE')
    expect(brief).not.toContain('undefined')
  })

  it('generatePosBrief reflects custom priorities', () => {
    const p = { ...DEFAULT_PROFILE, priorities_ranked: ['Health', 'Time', 'Money', 'Relationships', 'Compliance'] }
    const brief = generatePosBrief(p)
    expect(brief).toContain('Health, Time')
  })
})
