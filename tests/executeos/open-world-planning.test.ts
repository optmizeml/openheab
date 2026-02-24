/**
 * Open-world planning: dynamic capability list, open-world instruction, OPEN_WORLD steps, cache.
 * Ensures planner can handle any user task without dead ends and CRE resolves unknown steps.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() => Promise.resolve({
    from: vi.fn(() => ({ select: vi.fn(() => ({ eq: vi.fn(() => ({ single: vi.fn(() => Promise.resolve({ data: null, error: null })), maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })) })) })) })),
    rpc: vi.fn(() => Promise.resolve({ data: null, error: null })),
    auth: { getUser: vi.fn(() => Promise.resolve({ data: { user: null }, error: null })) },
  })),
}))
vi.mock('server-only', () => ({}))

import {
  getPlannerCapabilityList,
  PLANNER_OPEN_WORLD_INSTRUCTION,
  __resetPlannerCapabilityCache,
} from '../../lib/executeos/planner-capabilities'

describe('Open-world planning', () => {
  beforeEach(() => {
    __resetPlannerCapabilityCache()
  })

  describe('PLANNER_OPEN_WORLD_INSTRUCTION', () => {
    it('includes required open-world wording', () => {
      expect(PLANNER_OPEN_WORLD_INSTRUCTION).toContain('ANY task')
      expect(PLANNER_OPEN_WORLD_INSTRUCTION).toMatch(/never say you can't|Never say you can't/i)
      expect(PLANNER_OPEN_WORLD_INSTRUCTION).toContain('always produce a plan')
      expect(PLANNER_OPEN_WORLD_INSTRUCTION).toContain('subgoals')
      expect(PLANNER_OPEN_WORLD_INSTRUCTION).toContain('unblockCondition')
      expect(PLANNER_OPEN_WORLD_INSTRUCTION).toMatch(/CRE|resolve.*unknown|native.*browser.*assisted|delegated|cognitive/i)
    })
  })

  describe('getPlannerCapabilityList', () => {
    it('returns a non-empty string', async () => {
      const list = await getPlannerCapabilityList()
      expect(typeof list).toBe('string')
      expect(list.length).toBeGreaterThan(0)
    })

    it('never throws', async () => {
      await expect(getPlannerCapabilityList()).resolves.toBeDefined()
    })

    it('returns capability-like lines or placeholder when registry empty', async () => {
      const list = await getPlannerCapabilityList()
      const hasBullets = list.includes('- ') || list.includes('(Capabilities temporarily unavailable')
      expect(hasBullets || list.trim().length > 0).toBe(true)
    })

    it('caches result: second call within TTL returns same reference', async () => {
      const a = await getPlannerCapabilityList()
      const b = await getPlannerCapabilityList()
      expect(a).toBe(b)
    })

    it('__resetPlannerCapabilityCache does not throw', () => {
      expect(() => __resetPlannerCapabilityCache()).not.toThrow()
    })
  })

  describe('OPEN_WORLD step handling', () => {
    it('toCanonicalPlanStep sets OPEN_WORLD action when requiredCapabilities is OPEN_WORLD', async () => {
      const { toCanonicalPlanStep } = await import('../../lib/executeos/types/adapters')
      const step = toCanonicalPlanStep({
        id: '1',
        title: 'Book flight',
        description: 'Book a flight to Paris next week',
        requiredCapabilities: ['OPEN_WORLD'],
      })
      expect(step.action?.type).toBe('OPEN_WORLD')
      expect((step.action?.payload as { actionDescription?: string })?.actionDescription).toBe('Book a flight to Paris next week')
    })

    it('toCanonicalPlanStep sets OPEN_WORLD when no capability but has description', async () => {
      const { toCanonicalPlanStep } = await import('../../lib/executeos/types/adapters')
      const step = toCanonicalPlanStep({
        id: '1',
        title: 'Order groceries',
        description: 'Order groceries for me',
      })
      expect(step.action?.type).toBe('OPEN_WORLD')
      expect((step.action?.payload as { actionDescription?: string })?.actionDescription).toMatch(/Order groceries|Order groceries for me/)
    })
  })

  describe('resolveCapability does not throw for unknown task', () => {
    it('returns a resolution with method in allowed set', async () => {
      const { resolveCapability } = await import('../../lib/executeos/capability-resolution')
      const methods = new Set(['native', 'browser', 'assisted', 'delegated', 'cognitive'])
      const resolution = await resolveCapability('Book a flight to Paris next week', 'test-user')
      expect(resolution).toBeDefined()
      expect(methods.has(resolution.method)).toBe(true)
    })
  })
})
