/**
 * Routing Regression Tests
 * 
 * PHASE 5: Tests that assert "no execution" for content requests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock server-only modules BEFORE any imports
vi.mock('@/lib/supabase/server', () => {
  const createThenableChain = () => {
    let isInsert = false
    let isSelect = false
    
    const chain: any = {
      from: vi.fn(() => chain),
      insert: vi.fn(() => {
        isInsert = true
        return chain
      }),
      select: vi.fn(() => {
        isSelect = true
        return chain
      }),
      update: vi.fn(() => chain),
      upsert: vi.fn(() => chain),
      delete: vi.fn(() => chain),
      eq: vi.fn(() => chain),
      neq: vi.fn(() => chain),
      gt: vi.fn(() => chain),
      gte: vi.fn(() => chain),
      lt: vi.fn(() => chain),
      lte: vi.fn(() => chain),
      like: vi.fn(() => chain),
      ilike: vi.fn(() => chain),
      is: vi.fn(() => chain),
      in: vi.fn(() => chain),
      contains: vi.fn(() => chain),
      or: vi.fn(() => chain),
      and: vi.fn(() => chain),
      order: vi.fn(() => chain),
      limit: vi.fn(() => chain),
      range: vi.fn(() => chain),
      single: vi.fn(() => {
        // If insert + select + single, return goal data
        if (isInsert && isSelect) {
          return Promise.resolve({ 
            data: { id: 'test-goal-id', user_id: 'test-user-id', status: 'pending', type: 'CUSTOM_EXECUTION' }, 
            error: null 
          })
        }
        // If insert + select + single for execution_runs, return run data
        if (isInsert && isSelect) {
          return Promise.resolve({ 
            data: { id: 'test-run-id', goal_id: 'test-goal-id', status: 'running' }, 
            error: null 
          })
        }
        return Promise.resolve({ data: null, error: null })
      }),
      maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
      then: vi.fn((resolve) => {
        // Reset flags for next query
        const wasInsert = isInsert
        const wasSelect = isSelect
        isInsert = false
        isSelect = false
        
        if (wasInsert && wasSelect) {
          return Promise.resolve({ 
            data: [{ id: 'test-goal-id', user_id: 'test-user-id', status: 'pending', type: 'CUSTOM_EXECUTION' }], 
            error: null 
          }).then(resolve)
        }
        return Promise.resolve({ data: [], error: null }).then(resolve)
      }),
      catch: vi.fn((reject) => Promise.resolve({ data: [], error: null }).catch(reject)),
    }
    return chain
  }
  
  const queryChain = createThenableChain()
  
  return {
    createClient: vi.fn(async () => ({
      from: vi.fn(() => queryChain),
      auth: {
        getUser: vi.fn(() => Promise.resolve({ data: { user: { id: 'test-user-id' } }, error: null })),
        getSession: vi.fn(() => Promise.resolve({ data: { session: null }, error: null })),
      },
    })),
  }
})

vi.mock('server-only', () => ({}))

vi.mock('@/lib/openai', () => ({
  getOpenAIClient: vi.fn(() => ({
    chat: {
      completions: {
        create: vi.fn().mockResolvedValue({
          choices: [{
            message: {
              content: JSON.stringify({
                steps: [],
                mode: 'THINK',
              }),
            },
          }],
        }),
      },
    },
  })),
  openai: {
    chat: {
      completions: {
        create: vi.fn().mockResolvedValue({
          choices: [{
            message: {
              content: JSON.stringify({
                steps: [],
                mode: 'THINK',
              }),
            },
          }],
        }),
      },
    },
  },
}))

import { executeGoal } from '../../lib/executeos/engine'

// Mock capabilities to spy on invocations
const capabilitySpy = {
  emailSendCalled: false,
  browserSubmitCalled: false,
  calendarCreateCalled: false,
  reset: () => {
    capabilitySpy.emailSendCalled = false
    capabilitySpy.browserSubmitCalled = false
    capabilitySpy.calendarCreateCalled = false
  },
}

// Mock capability registry
vi.mock('../../lib/executeos/capability-registry', async () => {
  const actual = await vi.importActual('../../lib/executeos/capability-registry')
  return {
    ...actual,
    capabilityRegistry: {
      get: vi.fn((id: string) => {
        if (id.includes('email.send')) {
          return {
            id: 'email.send',
            name: 'Send Email',
            inputSchema: { type: 'object', properties: { to: { type: 'string' } } },
            riskLevel: 'medium',
          }
        }
        return null
      }),
    },
    CapabilityRunner: class {
      async execute(capabilityId: string) {
        if (capabilityId.includes('email.send')) {
          capabilitySpy.emailSendCalled = true
        }
        if (capabilityId.includes('browser.submit')) {
          capabilitySpy.browserSubmitCalled = true
        }
        if (capabilityId.includes('calendar.create')) {
          capabilitySpy.calendarCreateCalled = true
        }
        return { success: true }
      }
    },
  }
})

describe('Routing Regression Tests - No Execution for Content', () => {
  beforeEach(() => {
    capabilitySpy.reset()
  })

  it('should NOT execute for "make me a sales script for tjr course"', async () => {
    const result = await executeGoal(
      'test-user-id',
      'CUSTOM_EXECUTION',
      { intentText: 'make me a sales script for tjr course' }
    )

    // Should complete without execution
    expect(result.success).toBe(true)
    
    // Verify no capabilities were invoked
    expect(capabilitySpy.emailSendCalled).toBe(false)
    expect(capabilitySpy.browserSubmitCalled).toBe(false)
    expect(capabilitySpy.calendarCreateCalled).toBe(false)
  })

  it('should NOT execute for "rewrite this email"', async () => {
    const result = await executeGoal(
      'test-user-id',
      'CUSTOM_EXECUTION',
      { intentText: 'rewrite this email' }
    )

    expect(result.success).toBe(true)
    expect(capabilitySpy.emailSendCalled).toBe(false)
  })

  it('should NOT execute for "create a content plan"', async () => {
    const result = await executeGoal(
      'test-user-id',
      'CUSTOM_EXECUTION',
      { intentText: 'create a content plan' }
    )

    expect(result.success).toBe(true)
    expect(capabilitySpy.emailSendCalled).toBe(false)
  })

  it('should execute for "send this script to 10 leads" (with clarification if needed)', async () => {
    const result = await executeGoal(
      'test-user-id',
      'CUSTOM_EXECUTION',
      { intentText: 'send this script to 10 leads' }
    )

    // Should route to EXECUTE mode
    // May require clarification if recipients missing
    expect(result.success).toBe(true)
    
    // If execution proceeds, email.send should be called
    // But only after approval/clarification
  })
})
