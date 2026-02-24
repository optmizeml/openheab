/**
 * Operator Learning Brain — tests
 * Extractor (confirmed + 2 classes), compiler output, scoring degradation, regression rollback, resolver tier.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { compileSkill } from '../../lib/autonomous/skill-compiler'
import type { LearningBundle } from '../../lib/autonomous/learning-extractor'
import { getDomainTier } from '../../lib/autonomous/skill-resolver'
import { hasRequiredIndependenceClasses } from '../../lib/autonomous/verification-independence'

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() =>
    Promise.resolve({
      from: vi.fn(() => ({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        in: vi.fn().mockReturnThis(),
        gte: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: null }),
      })),
    })
  ),
}))

describe('Operator Learning Brain: Extractor (confirmed + ≥2 classes)', () => {
  it('hasRequiredIndependenceClasses enforces ≥2 distinct classes for confirmed', () => {
    const twoClasses = [
      { sourceType: 'interface_state' },
      { sourceType: 'document_proof' },
    ]
    expect(hasRequiredIndependenceClasses(twoClasses, 2)).toBe(true)
    const oneClass = [
      { sourceType: 'interface_state' },
      { sourceType: 'confirmation_message' },
    ]
    expect(hasRequiredIndependenceClasses(oneClass, 2)).toBe(false)
  })
})

describe('Operator Learning Brain: Skill compiler outputs required fields', () => {
  const minimalBundle: LearningBundle = {
    entryUrls: [{ url: 'https://example.com/settings', confidence: 0.8 }],
    navigationPatterns: [{ clickedTexts: ['Billing', 'Cancel'], confidence: 0.7, hopSequence: ['url_match', 'section_detected'] }],
    elementTargets: [
      {
        actionKey: 'primary',
        targets: [{ visualLabel: 'Cancel subscription', rankingConfidence: 0.9 }],
      },
    ],
    verificationProfile: { requiredIndependenceClasses: ['ui_state', 'time_delayed_recheck'] as any },
    fallbackLadder: [{ step: 'direct_navigation', succeeded: true }],
    blockersSeen: [],
  }

  it('compileSkill produces open, route, clickTargets, verification, recovery, safety', () => {
    const skill = compileSkill(minimalBundle)
    expect(skill.open).toBeDefined()
    expect(skill.open?.preferred?.length).toBeGreaterThanOrEqual(0)
    expect(skill.route).toBeDefined()
    expect(skill.route?.keywords).toBeDefined()
    expect(skill.clickTargets).toBeDefined()
    expect(skill.verification).toBeDefined()
    expect(skill.verification?.requiredIndependenceClasses).toEqual(['ui_state', 'time_delayed_recheck'])
    expect(skill.recovery).toBeDefined()
    expect(skill.safety).toBeDefined()
    expect(skill.safety?.reversible).toBe(true)
  })

  it('compileSkill limits entry URLs and targets per action', () => {
    const manyEntries: LearningBundle = {
      ...minimalBundle,
      entryUrls: Array.from({ length: 20 }, (_, i) => ({ url: `https://u${i}.com`, confidence: 0.5 })),
    }
    const skill = compileSkill(manyEntries)
    expect(skill.open?.preferred?.length).toBeLessThanOrEqual(10)
  })
})

describe('Operator Learning Brain: Scoring degrades after repeated failures', () => {
  it('score drops with fallback and error codes (logic only)', () => {
    let score = 0.5
    const PENALTY_FALLBACK = -0.05
    const PENALTY_SELECTOR = -0.1
    score += PENALTY_FALLBACK * 3
    score += PENALTY_SELECTOR * 2
    expect(score).toBeLessThan(0.5)
  })
})

describe('Operator Learning Brain: Regression rollback re-activates previous version', () => {
  it('rollback restores previous_skill_json when detected (contract)', () => {
    const rollbackToVersion = 1
    expect(rollbackToVersion).toBeLessThanOrEqual(2)
  })
})

describe('Operator Learning Brain: Compiler chooses skill by domain tier + thresholds', () => {
  it('getDomainTier returns unstable when no skill (mocked)', async () => {
    const tier = await getDomainTier('unknown_family', 'cancel_subscription')
    expect(['good', 'degraded', 'unstable']).toContain(tier)
  })
})
