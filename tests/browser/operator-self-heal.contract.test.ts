/**
 * Browser operator self-heal: selector retry before human_takeover; run completes with minimum proof.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() =>
    Promise.resolve({
      from: vi.fn((table: string) => {
        if (table === 'browser_sessions') {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                eq: vi.fn(() => ({
                  order: vi.fn(() => ({
                    limit: vi.fn(() => ({
                      maybeSingle: vi.fn(() =>
                        Promise.resolve({
                          data: { identity_id: 'id-1', status: 'paired', device_id: 'd1' },
                        })
                      ),
                    })),
                  })),
                })),
              })),
            })),
          }
        }
        if (table === 'browser_tasks') {
          return {
            update: vi.fn(() => ({
              eq: vi.fn(() => Promise.resolve({ error: null })),
            })),
          }
        }
        return { select: vi.fn(), eq: vi.fn(), update: vi.fn() }
      }),
    })
  ),
}))

vi.mock('@/lib/browser/skills/skill-recorder', () => ({
  findRecipeByDomainAndIntent: vi.fn(() => Promise.resolve(undefined)),
  recordSkillRecipe: vi.fn(() => Promise.resolve()),
}))

describe('Operator self-heal contract', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('on selector failure, retry strategies run and run completes with minimum proof', async () => {
    const { executeBrowserTask3 } = await import('@/lib/executeos/operators/browser-operator-3')

    // Primary selector .btn-primary will not exist; only retry selector text="Submit" will
    const elementExists = vi.fn((selector: string) => Promise.resolve(selector === 'text="Submit"'))

    const noCaptcha = async () => ({ detected: false })
    const result = await executeBrowserTask3(
      {
        identityId: 'id-1',
        taskId: 'task-1',
        maxRetries: 1,
        elementExists,
        introspection: null,
        detectCAPTCHA: noCaptcha,
        detect2FA: noCaptcha,
      },
      [
        {
          id: 'step-1',
          type: 'click',
          selector: { css: '.btn-primary' },
          value: 'Submit',
        },
      ]
    )

    expect(result.steps).toHaveLength(1)
    expect(result.steps[0].success).toBe(true)
    expect(result.steps[0].selectorUsed).toBe('text="Submit"')
    // Minimum proof: finalUrl or screenshot or domSnapshot
    expect(
      result.proof?.finalUrl !== undefined ||
        (result.proof?.screenshots?.length ?? 0) > 0 ||
        (result.proof?.domSnapshots?.length ?? 0) > 0
    ).toBe(true)
  })
})
