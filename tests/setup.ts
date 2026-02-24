/**
 * Vitest Global Setup
 * 
 * This file runs once before all tests.
 * Sets up deterministic environment and installs common mocks.
 * 
 * IMPORTANT: vi.mock() calls must be at the top level (hoisted),
 * so we define mocks here directly rather than calling functions.
 */

import '@testing-library/jest-dom'
import { vi, afterEach } from 'vitest'
import { setupTestEnvironment, setupUnhandledRejectionTrap } from './helpers/setup'

// Setup deterministic test environment
setupTestEnvironment()

// Surface uncaught exceptions (helps diagnose worker exits)
process.on('uncaughtException', (err) => {
  console.error('[UNCAUGHT EXCEPTION]', err?.message)
  if (err?.stack) console.error('[STACK]', err.stack)
})

// Setup unhandled rejection trap
const checkUnhandledRejections = setupUnhandledRejectionTrap()

// Global cleanup after each test: reduce worker crashes from open handles / timers / mocks
afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
})

// Mock server-only module FIRST (before any imports that use it)
// This prevents "server-only" import errors in tests
vi.mock('server-only', () => ({}))

// Deterministic fetch for tests (avoids "fetch disabled" / network errors in test paths)
const mockFetch = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) =>
  Promise.resolve({
    ok: true,
    status: 200,
    json: async () => ({}),
    text: async () => '',
    headers: new Headers(),
  } as Response)
)
vi.stubGlobal('fetch', mockFetch)

// Optional: mock central fetcher so code using it gets same deterministic response
vi.mock('@/lib/http/fetcher', () => ({
  fetcher: vi.fn((input: RequestInfo | URL, init?: RequestInit) =>
    (globalThis as any).fetch(input, init)
  ),
}))

// Hoist shared Supabase chain so mock factories can use it (vi.mock is hoisted)
const { sharedQueryChain, sharedAuth } = vi.hoisted(() => {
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
    then: vi.fn((resolve: (v: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)),
    catch: vi.fn((reject: (e: unknown) => void) => Promise.resolve({ data: [], error: null }).catch(reject)),
  }
  return {
    sharedQueryChain: chain,
    sharedAuth: {
      getUser: vi.fn(() => Promise.resolve({ data: { user: { id: 'test-user-id' } }, error: null })),
      getSession: vi.fn(() => Promise.resolve({ data: { session: null }, error: null })),
    },
  }
})

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    from: vi.fn(() => sharedQueryChain),
    auth: sharedAuth,
  })),
}))

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: vi.fn(() => ({
    from: vi.fn(() => sharedQueryChain),
    auth: sharedAuth,
  })),
}))

// Mock OpenAI
vi.mock('@/lib/openai', () => {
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
    getOpenAIClient: vi.fn(() => ({
      chat: {
        completions: {
          create: mockCreate,
        },
      },
    })),
    openai: {
      chat: {
        completions: {
          create: mockCreate,
        },
      },
    },
  }
})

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

// Export check function for use in tests if needed
export { checkUnhandledRejections }
