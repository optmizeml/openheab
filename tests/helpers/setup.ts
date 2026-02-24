/**
 * Canonical Test Setup
 * 
 * Sets deterministic environment for all tests.
 * This MUST be imported in vitest.setup.ts or test files.
 * 
 * Rules:
 * - TZ=UTC for consistent timestamps
 * - NODE_ENV=test
 * - Disables real network calls
 * - Sets required env vars with safe defaults
 * - Configures fake timers ONLY when explicitly requested
 * - Adds global unhandled rejection trap
 */

import { vi } from 'vitest'

/**
 * Set deterministic environment variables
 */
export function setupTestEnvironment() {
  // Timezone - always UTC for consistent timestamps
  process.env.TZ = 'UTC'
  
  // Node environment (set via vitest config, but ensure it's test)
  if (!process.env.NODE_ENV) {
    // Vitest sets this automatically, but ensure it's set
    Object.defineProperty(process.env, 'NODE_ENV', {
      value: 'test',
      writable: false,
      configurable: true,
    })
  }
  
  // Disable real network calls in tests
  process.env.DISABLE_NETWORK = '1'
  
  // Required env vars with safe defaults
  const requiredEnvVars = {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://test.supabase.co',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'test-anon-key',
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || 'test-service-key',
    OPENAI_API_KEY: process.env.OPENAI_API_KEY || 'test-openai-key',
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY || 'test-anthropic-key',
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
  }
  
  // Set defaults only if not already set
  Object.entries(requiredEnvVars).forEach(([key, defaultValue]) => {
    if (!process.env[key]) {
      process.env[key] = defaultValue
    }
  })
  
  // Mock fetch globally to prevent real network calls; allow known test endpoints to return safe responses
  if (typeof globalThis.fetch === 'undefined' || process.env.DISABLE_NETWORK === '1') {
    globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url
      if (url.includes('/public/runtime')) {
        return Promise.resolve(
          new Response(
            '<html><body>Runtime Node Pair pairing</body></html>',
            { status: 200, headers: { 'Content-Type': 'text/html' } }
          )
        )
      }
      if (url.includes('/api/runs/') && url.includes('/retry-info')) {
        return Promise.resolve(new Response(JSON.stringify({ retryAttempts: 0 }), { status: 200 }))
      }
      if (url.includes('/api/health') || url.endsWith('/api/health')) {
        return Promise.resolve(new Response(JSON.stringify({ ok: true, version: '1.0', timestamp: new Date().toISOString() }), { status: 200 }))
      }
      if (url.includes('/api/public/reference/')) {
        return Promise.resolve(new Response(JSON.stringify({ error: 'Reference not found', error_code: 'NOT_FOUND' }), { status: 404 }))
      }
      // Invite create without auth → 401 (test expectation)
      if (url.includes('/api/public/invite/create')) {
        return Promise.resolve(new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 }))
      }
      throw new Error('Real network calls are disabled in tests. Use mocks instead.')
    }) as any
  }
}

/**
 * Setup fake timers (ONLY call this in tests that explicitly need it)
 * 
 * Usage:
 *   import { setupFakeTimers } from '@/tests/helpers/setup'
 *   
 *   beforeEach(() => {
 *     setupFakeTimers()
 *   })
 *   
 *   afterEach(() => {
 *     vi.useRealTimers()
 *   })
 */
export function setupFakeTimers() {
  vi.useFakeTimers({
    now: new Date('2026-01-01T00:00:00Z'),
    toFake: ['setTimeout', 'setInterval', 'Date', 'nextTick'],
  })
}

/**
 * Setup global unhandled rejection trap
 * This will fail tests if there are unhandled promise rejections
 */
export function setupUnhandledRejectionTrap() {
  const unhandledRejections: Array<{ reason: any; promise: Promise<any> }> = []
  
  process.on('unhandledRejection', (reason, promise) => {
    unhandledRejections.push({ reason, promise })
    
    // Log the error with stack trace
    console.error('[UNHANDLED REJECTION]', reason)
    if (reason instanceof Error && reason.stack) {
      console.error('[STACK]', reason.stack)
    }
    
    // In test environment, fail the test
    if (process.env.NODE_ENV === 'test') {
      throw new Error(`Unhandled promise rejection: ${reason}`)
    }
  })
  
  // Return function to check for unhandled rejections
  return () => {
    if (unhandledRejections.length > 0) {
      throw new Error(`Found ${unhandledRejections.length} unhandled promise rejections`)
    }
  }
}

/**
 * Reset all test state
 * Call this in beforeEach to ensure clean state
 */
export function resetTestState() {
  vi.clearAllMocks()
  vi.restoreAllMocks()
}
