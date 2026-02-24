/**
 * Common Test Mocks - ONE SOURCE OF TRUTH
 * 
 * Shared mocks for Supabase, OpenAI, streaming, Stripe, and other server-only modules.
 * All tests MUST use these mocks instead of creating ad-hoc mocks.
 * 
 * Usage:
 *   import { setupCommonMocks, resetCommonMocks } from '@/tests/helpers/common-mocks'
 *   
 *   // In beforeEach or at top of file:
 *   const mocks = setupCommonMocks()
 *   
 *   // In afterEach:
 *   resetCommonMocks()
 */

import { vi } from 'vitest'

/**
 * Create hoisted mock factories
 * These are hoisted so they're available before imports
 * Uses a simple thenable chain mock (can be enhanced later with supabase-chain.ts)
 */
const createSupabaseMock = vi.hoisted(() => {
  // Create a simple thenable chain mock
  // Note: For more robust behavior, tests can import supabase-chain.ts directly
  const createThenableChain = () => {
    const chain: any = {
      from: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      select: vi.fn(() => chain),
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
      single: vi.fn(() => Promise.resolve({ data: null, error: null })),
      maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
      then: vi.fn((resolve) => Promise.resolve({ data: [], error: null }).then(resolve)),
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
    queryChain,
  }
})

const createOpenAIMock = vi.hoisted(() => {
  // Create OpenAI mock using the helper
  // Note: We can't import in hoisted context, so create inline
  const mockCreate = vi.fn().mockResolvedValue({
    id: 'mock-completion-id',
    object: 'chat.completion',
    created: Date.now(),
    model: 'gpt-4o-mini',
    choices: [{
      index: 0,
      message: {
        role: 'assistant',
        content: JSON.stringify({}),
      },
      finish_reason: 'stop',
    }],
    usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
  })
  
  return {
    chat: {
      completions: {
        create: mockCreate,
      },
    },
    mockCreate, // Expose for test customization
  }
})

/**
 * Setup all common mocks
 * MUST be called at the top of test files (before any imports)
 * 
 * Returns mock instances for test customization
 */
export function setupCommonMocks() {
  // Mock Supabase server module
  vi.mock('@/lib/supabase/server', () => ({
    createClient: createSupabaseMock.createClient,
  }))

  // Mock server-only module (prevents "server-only" import errors)
  vi.mock('server-only', () => ({}))

  // Mock OpenAI (use hoisted mock)
  vi.mock('@/lib/openai', () => ({
    getOpenAIClient: vi.fn(() => createOpenAIMock),
    openai: createOpenAIMock,
  }))
  
  // Mock Stripe (safe mock, no build-time init)
  vi.mock('stripe', () => {
    return {
      default: vi.fn(() => ({
        customers: {
          create: vi.fn().mockResolvedValue({ id: 'cus_test' }),
          retrieve: vi.fn().mockResolvedValue({ id: 'cus_test' }),
        },
        subscriptions: {
          create: vi.fn().mockResolvedValue({ id: 'sub_test' }),
          retrieve: vi.fn().mockResolvedValue({ id: 'sub_test' }),
        },
      })),
    }
  })
  
  return {
    supabaseMock: createSupabaseMock,
    openAIMock: createOpenAIMock,
  }
}

/**
 * Reset all common mocks
 * Call this in afterEach or beforeEach to ensure clean state
 */
export function resetCommonMocks() {
  vi.clearAllMocks()
}
