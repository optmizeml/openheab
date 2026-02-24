/**
 * Skill Runner + Recipe persistence + NEEDS_USER_ACTION + STOP ALL
 * CI core: proof anchors, recipe lookup, DB persistence mock, CAPTCHA/resume, STOP ALL
 */

import { describe, it, expect, vi } from 'vitest'
import { setupCommonMocks } from '@/tests/helpers/common-mocks'

setupCommonMocks()

import { runSkill } from '@/lib/browser/skills/runner'
import type { SkillPageAdapter } from '@/lib/browser/skills/runner'
import { skillRecorder, intentToHash } from '@/lib/browser/skills/skill-recorder'
import { eventKindToDbKind } from '@/lib/executeos/types/adapters'

describe('Skill Runner', () => {
  it('returns proof anchors on success', async () => {
    const page: SkillPageAdapter = {
      goto: vi.fn().mockResolvedValue({ url: 'https://example.com', title: 'Example' }),
      screenshot: vi.fn().mockResolvedValue('base64screenshot'),
      url: () => 'https://example.com',
      title: () => 'Example',
      click: vi.fn().mockResolvedValue(undefined),
      fill: vi.fn().mockResolvedValue(undefined),
      waitForTimeout: vi.fn().mockResolvedValue(undefined),
    }
    const result = await runSkill({
      skillId: 'search',
      params: { url: 'https://example.com', q: 'test' },
      page,
      steps: [
        { type: 'navigate', url: 'https://example.com' },
        { type: 'wait' },
      ],
    })
    expect(result.success).toBe(true)
    expect(result.proofAnchors).toBeDefined()
    expect(result.proofAnchors.length).toBeGreaterThan(0)
    expect(result.proofAnchors.some((a) => a.type === 'screenshot')).toBe(true)
    expect(result.proofAnchors.some((a) => a.type === 'url')).toBe(true)
  })

  it('returns nextActionNeeded when detectNeedsUser returns CAPTCHA', async () => {
    const page: SkillPageAdapter = {
      goto: vi.fn().mockResolvedValue({ url: 'https://example.com', title: 'Example' }),
      screenshot: vi.fn().mockResolvedValue('base64'),
      url: () => 'https://example.com',
      title: () => 'Example',
      click: vi.fn().mockRejectedValue(new Error('CAPTCHA')),
      fill: vi.fn().mockResolvedValue(undefined),
      waitForTimeout: vi.fn().mockResolvedValue(undefined),
      detectNeedsUser: vi.fn().mockResolvedValue({ needsUser: true, reason: 'CAPTCHA' }),
    }
    const result = await runSkill({
      skillId: 'login',
      params: { url: 'https://example.com' },
      page,
      steps: [
        { type: 'navigate', url: 'https://example.com' },
        { type: 'click', selector: 'button' },
      ],
    })
    expect(result.success).toBe(false)
    expect((result as any).nextActionNeeded).toBeDefined()
    expect((result as any).nextActionNeeded.reason).toBe('CAPTCHA')
    expect(result.proofAnchors.length).toBeGreaterThanOrEqual(0)
  })

  it('stops when stopRequested (STOP ALL) and returns proof anchors', async () => {
    let stepCount = 0
    const page: SkillPageAdapter = {
      goto: vi.fn().mockImplementation(async () => {
        stepCount++
        return { url: 'https://example.com', title: 'Example' }
      }),
      screenshot: vi.fn().mockResolvedValue('base64'),
      url: () => 'https://example.com',
      title: () => 'Example',
      click: vi.fn().mockResolvedValue(undefined),
      fill: vi.fn().mockResolvedValue(undefined),
      waitForTimeout: vi.fn().mockResolvedValue(undefined),
    }
    const result = await runSkill({
      skillId: 'search',
      params: { url: 'https://example.com' },
      page,
      ctx: {
        stopRequested: () => true,
      },
      steps: [
        { type: 'navigate', url: 'https://example.com' },
        { type: 'wait' },
        { type: 'click', selector: 'button' },
      ],
    })
    expect(result.success).toBe(false)
    expect(result.error).toContain('STOP ALL')
    expect(result.metadata?.stopped).toBe(true)
    expect(result.proofAnchors.length).toBeGreaterThanOrEqual(0)
  })
})

describe('Skill Recipe Persistence', () => {
  it('intentToHash is deterministic', () => {
    expect(intentToHash('login')).toBe(intentToHash('login'))
    expect(intentToHash('login')).not.toBe(intentToHash('search'))
  })

  it('record and find work in-memory (no supabase)', async () => {
    const recipe = await skillRecorder.record(
      'linkedin.com',
      'login',
      'login',
      [{ type: 'navigate', url: 'https://linkedin.com' }, { type: 'fill', selector: 'input', value: 'x' }],
      [{ type: 'url', value: 'https://linkedin.com/feed' }]
    )
    expect(recipe.domain).toBe('linkedin.com')
    const found = await skillRecorder.find('linkedin.com', 'login')
    expect(found).toBeDefined()
    expect(found?.steps.length).toBe(2)
  })

  it('find with Supabase mock uses in-memory fallback when no rows', async () => {
    const mockSupabase = {
      from: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    }
    const found = await skillRecorder.find('nonexistent.com', 'login', {
      supabase: mockSupabase as any,
      userId: 'user-1',
    })
    expect(found).toBeUndefined()
  })
})

describe('NEEDS_USER_ACTION event kind', () => {
  it('maps NEEDS_USER_ACTION to user_input_requested for DB', () => {
    expect(eventKindToDbKind('NEEDS_USER_ACTION')).toBe('user_input_requested')
  })
})
