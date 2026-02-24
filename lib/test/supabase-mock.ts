/**
 * Canonical Supabase Mock
 * 
 * Single source of truth for Supabase client mocking in tests.
 * Based on the working pattern from team-workspaces-handoffs.test.ts
 */

import { vi } from 'vitest'

export interface SupabaseMockFixtures {
  select?: Array<Record<string, any>>
  single?: Record<string, any> | null
  insert?: Array<Record<string, any>>
  update?: Array<Record<string, any>>
  delete?: { data: any; error: null }
  rpc?: any
}

/**
 * Create a fully chainable Supabase mock
 * 
 * Usage:
 * ```typescript
 * const mockSupabase = createSupabaseMock()
 * vi.mock('@/lib/supabase/server', () => ({
 *   createClient: vi.fn(async () => mockSupabase),
 * }))
 * 
 * // In tests:
 * const { createClient } = await import('@/lib/supabase/server')
 * const supabase = await createClient()
 * const queryChain = supabase.from('table')
 * queryChain.then.mockImplementationOnce(...)
 * ```
 */
export function createSupabaseMock(fixtures?: SupabaseMockFixtures) {
  // Create a thenable chain for query operations
  // This is returned by .from() and all subsequent chain methods
  const createThenableChain = () => {
    const chain: any = {
      // Query builder methods (return chain for chaining)
      from: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      select: vi.fn(() => chain),
      update: vi.fn(() => chain),
      delete: vi.fn(() => deleteUpdateChain), // delete() returns chainable query builder with filters
      
      // Filter methods (return chain for chaining)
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
      
      // Modifier methods (return chain for chaining)
      order: vi.fn(() => chain),
      limit: vi.fn(() => chain),
      range: vi.fn(() => chain),
      
      // Terminal methods (return promises)
      single: vi.fn(() => Promise.resolve({ data: fixtures?.single ?? null, error: null })),
      maybeSingle: vi.fn(() => Promise.resolve({ data: fixtures?.single ?? null, error: null })),
      
      // Make chain thenable for await support (when code does: await supabase.from(...).select(...))
      then: vi.fn((resolve: (value: any) => void) => {
        const data = fixtures?.select ?? []
        return Promise.resolve({ data, error: null }).then(resolve)
      }),
      catch: vi.fn((reject: (error: any) => void) => {
        return Promise.resolve({ data: [], error: null }).catch(reject)
      }),
    }
    return chain
  }
  
  // Create delete/update chain (these return a chainable query builder with filters)
  const deleteUpdateChain: any = {
    // Filter methods available after delete() or update()
    eq: vi.fn(() => deleteUpdateChain),
    neq: vi.fn(() => deleteUpdateChain),
    gt: vi.fn(() => deleteUpdateChain),
    gte: vi.fn(() => deleteUpdateChain),
    lt: vi.fn(() => deleteUpdateChain),
    lte: vi.fn(() => deleteUpdateChain),
    like: vi.fn(() => deleteUpdateChain),
    ilike: vi.fn(() => deleteUpdateChain),
    is: vi.fn(() => deleteUpdateChain),
    in: vi.fn(() => deleteUpdateChain),
    contains: vi.fn(() => deleteUpdateChain),
    or: vi.fn(() => deleteUpdateChain),
    and: vi.fn(() => deleteUpdateChain),
    // Make delete/update chain awaitable
    then: vi.fn((resolve: (value: any) => void) => {
      return Promise.resolve({ data: fixtures?.delete?.data ?? null, error: null }).then(resolve)
    }),
    catch: vi.fn((reject: (error: any) => void) => {
      return Promise.resolve({ data: null, error: null }).catch(reject)
    }),
  }
  
  // Create the thenable chain that will be returned by .from()
  const queryChain = createThenableChain()
  
  // Update queryChain.update to return deleteUpdateChain
  queryChain.update = vi.fn(() => deleteUpdateChain)
  
  // Add rpc to queryChain
  queryChain.rpc = vi.fn(() => Promise.resolve({ data: fixtures?.rpc ?? null, error: null }))
  
  // Create root mock - .from() returns the thenable chain, but root itself is NOT thenable
  const mockSupabase: any = {
    // .from() returns the thenable chain (not the root mock)
    from: vi.fn(() => queryChain),
    // Other methods also return the chain for consistency
    insert: vi.fn(() => queryChain),
    select: vi.fn(() => queryChain),
    update: vi.fn(() => deleteUpdateChain),
    delete: vi.fn(() => deleteUpdateChain),
    eq: vi.fn(() => queryChain),
    neq: vi.fn(() => queryChain),
    gt: vi.fn(() => queryChain),
    gte: vi.fn(() => queryChain),
    lt: vi.fn(() => queryChain),
    lte: vi.fn(() => queryChain),
    like: vi.fn(() => queryChain),
    ilike: vi.fn(() => queryChain),
    is: vi.fn(() => queryChain),
    in: vi.fn(() => queryChain),
    contains: vi.fn(() => queryChain),
    or: vi.fn(() => queryChain),
    and: vi.fn(() => queryChain),
    order: vi.fn(() => queryChain),
    limit: vi.fn(() => queryChain),
    range: vi.fn(() => queryChain),
    single: vi.fn(() => Promise.resolve({ data: fixtures?.single ?? null, error: null })),
    maybeSingle: vi.fn(() => Promise.resolve({ data: fixtures?.single ?? null, error: null })),
    // RPC calls
    rpc: vi.fn(() => Promise.resolve({ data: fixtures?.rpc ?? null, error: null })),
    // NO then/catch on root - prevents await createClient() from using them
  }
  
  return mockSupabase
}

/**
 * Helper to mock a select query result
 */
export function mockSelect(rows: Array<Record<string, any>>) {
  return {
    select: rows,
  }
}

/**
 * Helper to mock a single query result
 */
export function mockSingle(row: Record<string, any> | null) {
  return {
    single: row,
  }
}

/**
 * Helper to mock an insert result
 */
export function mockInsert(rows: Array<Record<string, any>>) {
  return {
    insert: rows,
  }
}

/**
 * Helper to mock an error
 */
export function mockError(message: string, code?: string) {
  return {
    data: null,
    error: {
      message,
      code: code || 'UNKNOWN',
      details: null,
      hint: null,
    },
  }
}

/**
 * Reset all mocks on a Supabase instance
 */
export function resetSupabaseMock(mockSupabase: any) {
  // Clear all mock call history
  Object.keys(mockSupabase).forEach(key => {
    if (typeof mockSupabase[key] === 'function' && 'mockClear' in mockSupabase[key]) {
      mockSupabase[key].mockClear()
    }
  })
  
  // Reset query chain
  const queryChain = mockSupabase.from()
  Object.keys(queryChain).forEach(key => {
    if (typeof queryChain[key] === 'function' && 'mockClear' in queryChain[key]) {
      queryChain[key].mockClear()
    }
  })
}
