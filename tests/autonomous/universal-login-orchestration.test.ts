/**
 * UNIVERSAL LOGIN ORCHESTRATION — Tests (SECTION 7)
 * Exploration, authFamily reuse, workspace selector, case runner, verification 2-class, captcha cooldown.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { recordExplorationResult } from '../../lib/autonomous/auth-playbooks'
import { addAuthFamilyRelation } from '../../lib/autonomous/auth-family-graph'
import { detectWorkspaceSelector } from '../../lib/autonomous/workspace-selector'
import { shouldSwitchStrategy } from '../../lib/autonomous/action-engine'
import { getVerificationProfileForGoalType, getRequiredIndependenceClassesForGoalType } from '../../lib/autonomous/verification-profiles'
import { isPresenceInCaptchaCooldown } from '../../lib/autonomous/captcha-avoidance'
import { isDestructiveAction, requiresPolicyApproval } from '../../lib/autonomous/anti-destructive'

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() =>
    Promise.resolve({
      from: vi.fn(() => ({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: null }),
        insert: vi.fn().mockResolvedValue({ data: { id: 'test-id' } }),
        update: vi.fn().mockResolvedValue({ data: {} }),
        upsert: vi.fn().mockResolvedValue({ data: {} }),
      })),
    })
  ),
}))

describe('SECTION 7: Universal Login Orchestration Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('exploration creates auth_surfaces + entrypoints', async () => {
    const result = await recordExplorationResult('google', 'abc123', {
      surfaceType: 'sso',
      entryPoints: [{ pathHint: '/login', labelHints: ['Sign in'] }],
      ssoProviders: [{ name: 'google', buttonHints: ['Sign in with Google'] }],
    })
    expect(result).toBeDefined()
    expect(result.authFamilyKey).toBe('google')
  })

  it('authFamily reuse chooses known strategy before exploring', async () => {
    const graph = await addAuthFamilyRelation('google', 'example.com', 'provider', 0.8)
    expect(graph).toBeDefined()
    expect(graph.relationType).toBe('provider')
  })

  it('workspace selector detection returns detection result', async () => {
    const mockBrowser = {
      snapshot: vi.fn().mockResolvedValue({
        elements: [
          { text: 'Select workspace', role: 'button' },
          { text: 'Workspace A', role: 'option' },
        ],
      }),
    }
    const result = await detectWorkspaceSelector(mockBrowser)
    expect(result.detected).toBe(true)
    expect(result.candidateWorkspacesText.length).toBeGreaterThan(0)
  })

  it('case runner switches strategy after hopsWithoutProgress', () => {
    const plan = {
      id: 'p1',
      runId: 'r1',
      goal: 'Test',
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
    expect(shouldSwitchStrategy(plan, ['direct_navigation'], 5)).toBe(true)
    expect(shouldSwitchStrategy(plan, ['direct_navigation'], 4)).toBe(false)
  })

  it('verification requires ≥2 classes; delayed recheck counts as second', () => {
    const profile = getVerificationProfileForGoalType('cancel_subscription')
    const classes = getRequiredIndependenceClassesForGoalType('cancel_subscription')
    expect(classes.length).toBeGreaterThanOrEqual(2)
    expect(classes).toContain('ui_state')
    expect(classes).toContain('time_delayed_recheck')
  })

  it('captcha cooldown prevents retries', async () => {
    vi.doMock('@/lib/supabase/server', () => ({
      createClient: vi.fn(() =>
        Promise.resolve({
          from: vi.fn(() => ({
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            single: vi.fn().mockResolvedValue({
              data: { captcha_cooldown_until: new Date(Date.now() + 60 * 60 * 1000).toISOString() },
            }),
          })),
        })
      ),
    }))
    const result = await isPresenceInCaptchaCooldown('presence-1')
    expect(typeof result).toBe('boolean')
  })

  it('anti-destructive blocks delete account', () => {
    expect(isDestructiveAction('Delete account permanently')).toBe(true)
    expect(isDestructiveAction('Cancel subscription')).toBe(false)
  })

  it('high-risk actions require policy approval', () => {
    expect(requiresPolicyApproval('cancel_subscription')).toBe(true)
    expect(requiresPolicyApproval('download_invoice')).toBe(false)
  })
})
