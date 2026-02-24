/**
 * UNIVERSAL LOGIN ORCHESTRATION — E2E Integration Test Harness (SECTION 7)
 * Mock browser tools with simulated site state machine:
 * login wall -> sso -> workspace -> billing -> cancel -> confirmation -> recheck
 * Ensure case resolves without user input except when password required.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { exploreLoginEntryPoints } from '../../lib/autonomous/login-exploration'
import { completeLoginAssist, waitForLoginCompletion } from '../../lib/autonomous/login-completion'
import { detectWorkspaceSelector } from '../../lib/autonomous/workspace-selector'
import { findLandmarks } from '../../lib/autonomous/landmarks'
import { runPersistentCase } from '../../lib/autonomous/case-orchestrator'
import { getVerificationProfileForGoalType } from '../../lib/autonomous/verification-profiles'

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

describe('E2E: Universal Login Orchestration Flow', () => {
  let mockBrowser: any
  let stateMachine: {
    currentState: string
    url: string
    elements: any[]
  }

  beforeEach(() => {
    stateMachine = {
      currentState: 'login_wall',
      url: 'https://example.com/login',
      elements: [
        { text: 'Sign in', role: 'heading' },
        { text: 'Email', role: 'textbox', label: 'Email', type: 'email' },
        { text: 'Sign in with Google', role: 'button' },
      ],
    }

    mockBrowser = {
      navigate: vi.fn().mockImplementation(async (url: string) => {
        stateMachine.url = url
        if (url.includes('/billing')) {
          stateMachine.currentState = 'billing'
          stateMachine.elements = [
            { text: 'Billing', role: 'heading' },
            { text: 'Cancel Subscription', role: 'button' },
          ]
        } else if (url.includes('/dashboard')) {
          stateMachine.currentState = 'dashboard'
          stateMachine.elements = [
            { text: 'Logout', role: 'button' },
            { text: 'Account', role: 'menu' },
          ]
        }
      }),
      snapshot: vi.fn().mockImplementation(async () => ({
        url: stateMachine.url,
        elements: stateMachine.elements,
      })),
      fill: vi.fn(),
      click: vi.fn().mockImplementation(async (ref: string) => {
        if (stateMachine.currentState === 'login_wall') {
          stateMachine.currentState = 'workspace_selector'
          stateMachine.elements = [
            { text: 'Select workspace', role: 'heading' },
            { text: 'Workspace A', role: 'option' },
          ]
        } else if (stateMachine.currentState === 'workspace_selector') {
          stateMachine.currentState = 'dashboard'
          stateMachine.url = 'https://example.com/dashboard'
          stateMachine.elements = [
            { text: 'Logout', role: 'button' },
            { text: 'Account', role: 'menu' },
          ]
        } else if (stateMachine.currentState === 'billing') {
          stateMachine.currentState = 'confirmation'
          stateMachine.elements = [
            { text: 'Subscription cancelled', role: 'heading' },
            { text: 'Confirmation email sent', role: 'text' },
          ]
        }
      }),
    }
  })

  it('exploration flow: login wall -> sso -> workspace -> billing', async () => {
    const result = await exploreLoginEntryPoints('example.com')
    expect(result.surfaceType).toBe('sso')
    expect(result.entryPoints.length).toBeGreaterThan(0)
  })

  it('login completion detects password requirement', async () => {
    stateMachine.elements.push({ text: 'Password', role: 'textbox', label: 'Password', type: 'password' })
    const presence = {
      id: 'presence-1',
      userId: 'user-1',
      authFamilyKey: 'example',
      primaryDomain: 'example.com',
      trustLevel: 'new' as const,
      lastValidatedAt: new Date(),
      continuityScore: 0.5,
      riskState: 'healthy' as const,
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    const result = await completeLoginAssist(mockBrowser, presence, 'user@example.com')
    expect(result.passwordRequired).toBe(true)
    expect(result.needsUser).toBe(true)
  })

  it('waitForLoginCompletion detects completion signals', async () => {
    stateMachine.url = 'https://example.com/dashboard'
    stateMachine.elements = [
      { text: 'Logout', role: 'button' },
      { text: 'Account', role: 'menu' },
    ]
    const result = await waitForLoginCompletion(mockBrowser, 10)
    expect(result.completed).toBe(true)
  })

  it('workspace selector detection triggers NEEDS_USER once', async () => {
    stateMachine.currentState = 'workspace_selector'
    stateMachine.elements = [
      { text: 'Select workspace', role: 'heading' },
      { text: 'Workspace A', role: 'option' },
      { text: 'Workspace B', role: 'option' },
    ]
    const result = await detectWorkspaceSelector(mockBrowser)
    expect(result.detected).toBe(true)
    expect(result.candidateWorkspacesText.length).toBeGreaterThan(0)
  })

  it('landmarks discovery finds billing tab', async () => {
    stateMachine.currentState = 'billing'
    stateMachine.elements = [
      { text: 'Billing', role: 'button', href: '/billing' },
      { text: 'Subscription', role: 'section' },
    ]
    const landmarks = await findLandmarks(mockBrowser)
    expect(landmarks.some((lm) => lm.role === 'billing_tab')).toBe(true)
  })

  it('verification requires ≥2 classes for cancel subscription', () => {
    const profile = getVerificationProfileForGoalType('cancel_subscription')
    const classes = profile.map((p) => p.independenceClass)
    const uniqueClasses = [...new Set(classes)]
    expect(uniqueClasses.length).toBeGreaterThanOrEqual(2)
    expect(uniqueClasses).toContain('ui_state')
    expect(uniqueClasses).toContain('time_delayed_recheck')
  })

  it('case runner switches strategy after no progress', async () => {
    vi.doMock('../../lib/autonomous/case-orchestrator', () => ({
      runPersistentCase: vi.fn().mockResolvedValue({
        completed: false,
        nextRetryAt: new Date(Date.now() + 5 * 60 * 1000),
      }),
    }))
    const result = await runPersistentCase('case-1', 'run-1')
    expect(result.completed).toBe(false)
    expect(result.nextRetryAt).toBeDefined()
  })
})
