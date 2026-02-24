/**
 * Shared Supabase Mock Utility
 * 
 * Provides consistent mocking for all tests that need Supabase client
 * Prevents server-only import errors in test files
 * 
 * Usage:
 *   import { vi } from 'vitest'
 *   import { setupSupabaseMock, makeSupabaseMock, createChain, createQueryBuilder } from './helpers/supabase-mock'
 *   
 *   // Fluent mock with table data (for coordination, reputation, etc.):
 *   const supabase = makeSupabaseMock({ counterparty_coordination_state: [], execution_events: [] })
 *   
 *   // Single-table chainable builder (for ad-hoc tests):
 *   const chain = createQueryBuilder([{ id: '1', name: 'a' }])
 *   const { data } = await chain.select().eq('id', '1').maybeSingle()
 *   
 *   // At top of file (before imports that use supabase/server):
 *   setupSupabaseMock()
 */

import { vi } from 'vitest'

/** Table data: table name -> array of rows (objects) */
export type TableData = Record<string, Record<string, unknown>[]>

/**
 * Create a chainable query builder with optional initial data.
 * Each method returns the same builder until terminal (maybeSingle/single/then).
 * Use for tests that need .select().eq().eq().gte().order().limit().maybeSingle().
 */
export function createQueryBuilder(initialData: Record<string, unknown>[] = []) {
  const client = makeSupabaseMock({ _single: initialData })
  return client.from('_single')
}

/**
 * Create a fluent Supabase mock that returns deterministic rows from provided tables.
 * Supports: from(table).select().eq().gte().lte().order().limit().maybeSingle() / single()
 * maybeSingle() -> { data: row | null, error: null }
 * single() -> { data: row, error: null } or { data: null, error: { message: 'not_found' } }
 */
export function makeSupabaseMock(tables: TableData = {}) {
  function filterRows(rows: Record<string, unknown>[], filters: { col: string; op: string; value: unknown }[]): Record<string, unknown>[] {
    return rows.filter((row) => {
      for (const f of filters) {
        const v = row[f.col]
        if (f.op === 'eq' && v !== f.value) return false
        if (f.op === 'neq' && v === f.value) return false
        if (f.op === 'gte' && (v as number) < (f.value as number)) return false
        if (f.op === 'lte' && (v as number) > (f.value as number)) return false
        if (f.op === 'in') {
          if (!Array.isArray(f.value) || !f.value.includes(v)) return false
        }
      }
      return true
    })
  }

  function buildChain(tableName: string, filters: { col: string; op: string; value: unknown }[] = [], opts: { orderCol?: string; ascending?: boolean; limitNum?: number } = {}) {
    const rows = tables[tableName] ?? []
    const filtered = filterRows(rows, filters)
    let result = filtered
    if (opts.orderCol !== undefined) {
      result = [...result].sort((a, b) => {
        const aVal = (a[opts.orderCol!] as string) ?? ''
        const bVal = (b[opts.orderCol!] as string) ?? ''
        return opts.ascending === false ? (bVal < aVal ? -1 : bVal > aVal ? 1 : 0) : (aVal < bVal ? -1 : aVal > bVal ? 1 : 0)
      })
    }
    if (opts.limitNum !== undefined) result = result.slice(0, opts.limitNum)

    const chain: any = {
      select: (_cols?: string) => chain,
      eq: (col: string, value: unknown) => buildChain(tableName, [...filters, { col, op: 'eq', value }], opts),
      neq: (col: string, value: unknown) => buildChain(tableName, [...filters, { col, op: 'neq', value }], opts),
      gte: (col: string, value: unknown) => buildChain(tableName, [...filters, { col, op: 'gte', value }], opts),
      lte: (col: string, value: unknown) => buildChain(tableName, [...filters, { col, op: 'lte', value }], opts),
      in: (col: string, values: unknown[]) => buildChain(tableName, [...filters, { col, op: 'in', value: values }], opts),
      or: (_pred: string) => chain,
      ilike: (_col: string, _pattern: string) => chain,
      like: (_col: string, _pattern: string) => chain,
      order: (col: string, orderOpts?: { ascending?: boolean }) => buildChain(tableName, filters, { ...opts, orderCol: col, ascending: orderOpts?.ascending !== false }),
      limit: (n: number) => buildChain(tableName, filters, { ...opts, limitNum: n }),
      range: (_from: number, _to: number) => buildChain(tableName, filters, { ...opts, limitNum: (_to - _from + 1) }),
      insert: (_payload: unknown) => Promise.resolve({ data: null, error: null }),
      update: (_payload: unknown) => chain,
      upsert: (_payload: unknown) => Promise.resolve({ data: null, error: null }),
      delete: () => chain,
      maybeSingle: () => Promise.resolve({ data: result[0] ?? null, error: null }),
      single: () => Promise.resolve(result[0] != null ? { data: result[0], error: null } : { data: null, error: { message: 'not_found' } }),
      then: (resolve: (v: { data: typeof result; error: null }) => void) => Promise.resolve({ data: result, error: null }).then(resolve),
      catch: (reject: (e: unknown) => void) => Promise.resolve({ data: result, error: null }).catch(reject),
    }
    return chain
  }

  const client = {
    from: (tableName: string) => buildChain(tableName),
    auth: {
      getUser: () => Promise.resolve({ data: { user: { id: 'test-user-id' } }, error: null }),
      getSession: () => Promise.resolve({ data: { session: null }, error: null }),
    },
  }
  return client
}

/**
 * Legacy chain for tests that mock per-call (then/single/maybeSingle return promises).
 * Use makeSupabaseMock when tests need real chaining (.eq().eq().order().maybeSingle()).
 * createChain() returns plain functions; createThenableChain() returns vi.fn() for mockImplementation.
 */
export function createChain(overrides?: { single?: () => Promise<{ data: unknown; error: unknown }>; maybeSingle?: () => Promise<{ data: unknown; error: unknown }> }) {
  const chain: any = {
    from: () => chain,
    insert: () => chain,
    select: () => chain,
    update: () => chain,
    upsert: () => chain,
    delete: () => chain,
    eq: () => chain,
    neq: () => chain,
    gt: () => chain,
    gte: () => chain,
    lt: () => chain,
    lte: () => chain,
    like: () => chain,
    ilike: () => chain,
    is: () => chain,
    in: () => chain,
    or: () => chain,
    and: () => chain,
    order: () => chain,
    limit: () => chain,
    range: () => chain,
    single: overrides?.single ?? (() => Promise.resolve({ data: null, error: null })),
    maybeSingle: overrides?.maybeSingle ?? (() => Promise.resolve({ data: null, error: null })),
    then: (resolve: (v: { data: unknown[]; error: null }) => void) => Promise.resolve({ data: [], error: null }).then(resolve),
    catch: (reject: (e: unknown) => void) => Promise.resolve({ data: [], error: null }).catch(reject),
  }
  return chain
}

/** Chain with vi.fn() on every method so tests can use .mockImplementation() */
function createThenableChain() {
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
    or: vi.fn(() => chain),
    and: vi.fn(() => chain),
    order: vi.fn(() => chain),
    limit: vi.fn(() => chain),
    range: vi.fn(() => chain),
    single: vi.fn(() => Promise.resolve({ data: null, error: null })),
    maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
    then: vi.fn((resolve: (v: { data: unknown[]; error: null }) => void) => Promise.resolve({ data: [], error: null }).then(resolve)),
    catch: vi.fn((reject: (e: unknown) => void) => Promise.resolve({ data: [], error: null }).catch(reject)),
  }
  return chain
}

export function createSupabaseMock() {
  const queryChain = createThenableChain()
  const mockClient = {
    from: vi.fn(() => queryChain),
    auth: {
      getUser: vi.fn(() => Promise.resolve({ data: { user: { id: 'test-user-id' } }, error: null })),
      getSession: vi.fn(() => Promise.resolve({ data: { session: null }, error: null })),
    },
  }
  return {
    createClient: vi.fn(async () => mockClient),
    queryChain,
    mockClient,
  }
}

/**
 * Setup Supabase mock - MUST be called before importing modules that use supabase/server
 * This must use vi.hoisted() to ensure the mock is available before imports
 */
export function setupSupabaseMock() {
  const mock = vi.hoisted(() => createSupabaseMock())
  
  vi.mock('@/lib/supabase/server', () => ({
    createClient: mock.createClient,
  }))
  
  // Also mock server-only to prevent import errors
  vi.mock('server-only', () => ({}))
  
  return mock
}
