/**
 * Execution mode policy: Assist vs Execute drives real behavior.
 * Assist: never run irreversible/side-effect steps without explicit approval event.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { getExecutionPolicy, determineExecutionMode } from '@/lib/executeos/execution-policy'

const mockFrom = vi.fn()
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() => ({ from: mockFrom })),
}))

vi.mock('@/lib/executeos/capabilities', () => ({
  checkCapability: vi.fn().mockResolvedValue({
    available: true,
    requiresIntegration: undefined,
    integrationConnected: undefined,
    canSimulate: false,
  }),
}))

vi.mock('@/lib/executeos/plans', () => ({
  canExecuteEmail: vi.fn().mockResolvedValue({ allowed: true }),
  canExecuteAction: vi.fn().mockResolvedValue({ allowed: true }),
}))

vi.mock('@/lib/executeos/negative-intelligence', () => ({
  checkNegativeIntelligence: vi.fn().mockResolvedValue({ allowed: true }),
}))

describe('Execution mode policy', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('getExecutionPolicy returns assist preference when user_preferences.execution_mode is assist', async () => {
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: null, error: null }),
      maybeSingle: vi.fn().mockResolvedValue({ data: { execution_mode: 'assist' }, error: null }),
    })
    const policy = await getExecutionPolicy('user-1')
    expect(policy.mode).toBe('assist')
    expect(policy.requirePerStepConfirmation).toBe(true)
    expect(policy.autoExecuteBrowser).toBe(false)
  })

  it('getExecutionPolicy returns execute preference when user_preferences.execution_mode is execute', async () => {
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: null, error: null }),
      maybeSingle: vi.fn().mockResolvedValue({ data: { execution_mode: 'execute' }, error: null }),
    })
    const policy = await getExecutionPolicy('user-1')
    expect(policy.mode).toBe('execute')
    expect(policy.requirePerStepConfirmation).toBe(false)
    expect(policy.autoExecuteBrowser).toBe(true)
  })

  it('getExecutionPolicy defaults to execute when no preference', async () => {
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: null, error: null }),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    })
    const policy = await getExecutionPolicy('user-1')
    expect(policy.mode).toBe('execute')
  })

  it('Assist mode: determineExecutionMode returns ask_user for OPEN_WORLD (side-effect)', async () => {
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: null, error: null }),
      maybeSingle: vi.fn().mockResolvedValue({ data: { execution_mode: 'assist' }, error: null }),
    })
    const decision = await determineExecutionMode({
      goalId: 'g1',
      runId: 'r1',
      userId: 'user-1',
      stepId: 's1',
      capability: 'OPEN_WORLD',
      riskLevel: 'safe',
      isIrreversible: false,
    })
    expect(decision.mode).toBe('ask_user')
    expect(decision.canProceed).toBe(false)
    expect(decision.reason).toContain('Assist')
  })

  it('Assist mode: determineExecutionMode returns ask_user for browser capability', async () => {
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { execution_mode: 'assist' }, error: null }),
    })
    const decision = await determineExecutionMode({
      goalId: 'g1',
      runId: 'r1',
      userId: 'user-1',
      stepId: 's1',
      capability: 'browser.fillForm',
      riskLevel: 'safe',
      isIrreversible: false,
    })
    expect(decision.mode).toBe('ask_user')
    expect(decision.canProceed).toBe(false)
  })

  it('Execute mode: determineExecutionMode can return execute for capability when available', async () => {
    mockFrom.mockImplementation((table: string) => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue(table === 'goals' ? { data: null, error: null } : { data: null, error: null }),
      maybeSingle: vi.fn().mockResolvedValue({ data: table === 'user_preferences' ? { execution_mode: 'execute' } : null, error: null }),
    }))
    const decision = await determineExecutionMode({
      goalId: 'g1',
      runId: 'r1',
      userId: 'user-1',
      stepId: 's1',
      capability: 'content.generate',
      riskLevel: 'safe',
      isIrreversible: false,
    })
    expect(decision.mode).toBe('execute')
    expect(decision.canProceed).toBe(true)
  })
})
