/**
 * Supabase Query Chain Mock Helper
 * 
 * Provides a fully compatible Supabase query builder mock that supports:
 * - Chaining: from().select().eq().order().limit()
 * - Promises: await query or query.then()
 * - Insert/Update/Delete operations
 * - Single/MaybeSingle selectors
 * 
 * Usage:
 *   import { createSupabaseChainMock } from '@/tests/helpers/supabase-chain'
 *   const mockChain = createSupabaseChainMock({ data: [...], error: null })
 */

import { vi } from 'vitest'

export interface SupabaseMockData {
  data: any
  error: any
}

export interface SupabaseChainMock {
  from: (table: string) => SupabaseChainMock
  insert: (values: any) => SupabaseChainMock
  update: (values: any) => SupabaseChainMock
  upsert: (values: any) => SupabaseChainMock
  delete: () => SupabaseChainMock
  select: (columns?: string) => SupabaseChainMock
  eq: (column: string, value: any) => SupabaseChainMock
  neq: (column: string, value: any) => SupabaseChainMock
  gt: (column: string, value: any) => SupabaseChainMock
  gte: (column: string, value: any) => SupabaseChainMock
  lt: (column: string, value: any) => SupabaseChainMock
  lte: (column: string, value: any) => SupabaseChainMock
  like: (column: string, pattern: string) => SupabaseChainMock
  ilike: (column: string, pattern: string) => SupabaseChainMock
  is: (column: string, value: any) => SupabaseChainMock
  in: (column: string, values: any[]) => SupabaseChainMock
  contains: (column: string, value: any) => SupabaseChainMock
  or: (filter: string) => SupabaseChainMock
  and: (filter: string) => SupabaseChainMock
  order: (column: string, options?: { ascending?: boolean }) => SupabaseChainMock
  limit: (count: number) => SupabaseChainMock
  range: (from: number, to: number) => SupabaseChainMock
  single: () => Promise<SupabaseMockData>
  maybeSingle: () => Promise<SupabaseMockData>
  then: <TResult1 = SupabaseMockData, TResult2 = never>(
    onfulfilled?: ((value: SupabaseMockData) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null
  ) => Promise<TResult1 | TResult2>
  catch: <TResult = never>(
    onrejected?: ((reason: any) => TResult | PromiseLike<TResult>) | null
  ) => Promise<SupabaseMockData | TResult>
}

interface QueryContext {
  table: string | null
  operation: 'select' | 'insert' | 'update' | 'delete' | null
  filters: Record<string, any>
  columns: string | undefined
  values: any
  limit: number | null
  order: { column: string; ascending: boolean } | null
  isSingle: boolean
  isMaybeSingle: boolean
  selectCalled: boolean
  executed: boolean
  cachedResult: SupabaseMockData | null
  lastInserted: any[] | null
  debugAwaitStack?: string
}

// Global debug state for tripwire
const globalDebugState = {
  selectAccessCalls: 0,
  selectInvokeCalls: 0,
  awaitWithoutOperation: 0,
}

/**
 * Class-based Supabase Query Builder Mock
 * Uses a shared context object to preserve state across method calls
 */
class SupabaseQueryMock implements SupabaseChainMock {
  private ctx: QueryContext
  private defaultResponse: SupabaseMockData
  private customHandlers?: {
    insert?: (table: string, values: any) => SupabaseMockData
    update?: (table: string, values: any, filters: any) => SupabaseMockData
    delete?: (table: string, filters: any) => SupabaseMockData
    select?: (table: string, columns?: string, filters?: any) => SupabaseMockData
  }

  constructor(
    defaultResponse: SupabaseMockData = { data: [], error: null },
    customHandlers?: {
      insert?: (table: string, values: any) => SupabaseMockData
      update?: (table: string, values: any, filters: any) => SupabaseMockData
      delete?: (table: string, filters: any) => SupabaseMockData
      select?: (table: string, columns?: string, filters?: any) => SupabaseMockData
    }
  ) {
    this.defaultResponse = defaultResponse
    this.customHandlers = customHandlers
    this.ctx = {
      table: null,
      operation: null,
      filters: {},
      columns: undefined,
      values: null,
      limit: null,
      order: null,
      isSingle: false,
      isMaybeSingle: false,
      selectCalled: false,
      executed: false,
      cachedResult: null,
      lastInserted: null,
    }

    // Make methods OWN PROPERTIES (not prototype) to survive wrapping/cloning
    const self = this
    
    // select with tripwire getter
    let selectInvoked = false
    Object.defineProperty(this, 'select', {
      get() {
        globalDebugState.selectAccessCalls++
        return (columns?: string) => {
          globalDebugState.selectInvokeCalls++
          selectInvoked = true
          self.logDebug('select', columns)
          self.ctx.operation = 'select'
          self.ctx.columns = columns
          self.ctx.selectCalled = true
          return self
        }
      },
      enumerable: true,
      configurable: true,
    })

    // insert as own property
    this.insert = ((values: any) => {
      this.logDebug('insert', values)
      this.ctx.operation = 'insert'
      this.ctx.values = values
      this.ctx.selectCalled = false
      this.ctx.lastInserted = null
      return this
    }) as any

    // update as own property with logging
    this.update = ((values: any) => {
      this.logDebug('update', values)
      this.ctx.operation = 'update'
      this.ctx.values = values
      return this
    }) as any

    // upsert as own property
    this.upsert = ((values: any) => {
      this.ctx.operation = 'insert'
      this.ctx.values = values
      return this
    }) as any

    // delete as own property
    this.delete = (() => {
      this.ctx.operation = 'delete'
      return this
    }) as any

    // eq as own property
    this.eq = ((column: string, value: any) => {
      this.ctx.filters[column] = value
      return this
    }) as any

    // order as own property
    this.order = ((column: string, options?: { ascending?: boolean }) => {
      this.ctx.order = { column, ascending: options?.ascending !== false }
      return this
    }) as any

    // limit as own property
    this.limit = ((count: number) => {
      this.ctx.limit = count
      return this
    }) as any

    // single as own property
    this.single = (() => {
      this.ctx.isSingle = true
      return this.execute()
    }) as any

    // maybeSingle as own property
    this.maybeSingle = (() => {
      this.ctx.isMaybeSingle = true
      return this.execute()
    }) as any
  }

  private logDebug(...args: any[]) {
    if (process.env.DEBUG_SUPABASE_MOCK === '1') {
      console.log('[SupabaseMock]', ...args)
    }
  }

  private execute(): Promise<SupabaseMockData> {
    // If already executed, return cached result (idempotent behavior)
    if (this.ctx.executed && this.ctx.cachedResult) {
      this.logDebug('Returning cached result', this.ctx.cachedResult)
      return Promise.resolve(this.ctx.cachedResult)
    }

    this.logDebug('Executing query', {
      table: this.ctx.table,
      operation: this.ctx.operation,
      values: this.ctx.values,
      selectCalled: this.ctx.selectCalled,
      isSingle: this.ctx.isSingle,
      isMaybeSingle: this.ctx.isMaybeSingle,
    })

    let response = this.defaultResponse

    // Apply custom handlers
    if (this.customHandlers && this.ctx.table) {
      if (this.ctx.operation === 'insert' && this.customHandlers.insert) {
        // Pass values as-is to handler (handler should handle both object and array)
        const payload = this.ctx.values
        
        this.logDebug('Calling insert handler', this.ctx.table, payload)
        response = this.customHandlers.insert(this.ctx.table, payload)
        
        // Store inserted rows for select() after insert
        // Normalize response.data to array for consistent handling
        if (Array.isArray(response.data)) {
          this.ctx.lastInserted = response.data
        } else if (response.data) {
          // If handler returns single object, wrap in array
          this.ctx.lastInserted = [response.data]
        } else {
          this.ctx.lastInserted = []
        }
        
        this.logDebug('Insert handler response', response)
        this.logDebug('Stored lastInserted', this.ctx.lastInserted)
      } else if (this.ctx.operation === 'update' && this.customHandlers.update) {
        response = this.customHandlers.update(this.ctx.table, this.ctx.values, this.ctx.filters)
      } else if (this.ctx.operation === 'delete' && this.customHandlers.delete) {
        response = this.customHandlers.delete(this.ctx.table, this.ctx.filters)
      } else if (this.ctx.operation === 'select' && this.customHandlers.select) {
        response = this.customHandlers.select(this.ctx.table, this.ctx.columns, this.ctx.filters)
      }
    }

    // If insert().select() was called, return the inserted rows
    if (this.ctx.operation === 'insert' && this.ctx.selectCalled && this.ctx.lastInserted) {
      response = { data: this.ctx.lastInserted, error: null }
    }

    // Apply ordering
    if (this.ctx.order && Array.isArray(response.data)) {
      const sorted = [...response.data]
      sorted.sort((a: any, b: any) => {
        const aVal = a[this.ctx.order!.column]
        const bVal = b[this.ctx.order!.column]
        if (this.ctx.order!.ascending) {
          return aVal > bVal ? 1 : aVal < bVal ? -1 : 0
        } else {
          return aVal < bVal ? 1 : aVal > bVal ? -1 : 0
        }
      })
      response = { ...response, data: sorted }
    }

    // Apply limit
    if (this.ctx.limit !== null && Array.isArray(response.data)) {
      response = { ...response, data: response.data.slice(0, this.ctx.limit) }
    }

    // Apply single/maybeSingle
    if (this.ctx.isSingle || this.ctx.isMaybeSingle) {
      if (Array.isArray(response.data)) {
        response = {
          data: response.data.length > 0 ? response.data[0] : (this.ctx.isMaybeSingle ? null : response.data[0]),
          error: response.data.length === 0 && !this.ctx.isMaybeSingle ? { message: 'No rows found' } : response.error,
        }
      }
    }

    // Cache result for idempotent behavior
    this.ctx.executed = true
    this.ctx.cachedResult = response

    this.logDebug('Query result', response)

    return Promise.resolve(response)
  }

  from(table: string): SupabaseChainMock {
    this.logDebug('from', table)
    this.ctx.table = table
    // Reset execution state when starting a new query
    this.ctx.executed = false
    this.ctx.cachedResult = null
    this.ctx.operation = null // Reset operation
    this.ctx.filters = {}
    this.ctx.values = null
    this.ctx.selectCalled = false
    this.ctx.lastInserted = null
    return this
  }

  // Methods are now own properties defined in constructor
  insert!: (values: any) => SupabaseChainMock
  update!: (values: any) => SupabaseChainMock
  upsert!: (values: any) => SupabaseChainMock
  delete!: () => SupabaseChainMock

  // select is now an own property defined in constructor with tripwire getter
  select!: (columns?: string) => SupabaseChainMock

  // eq is now an own property defined in constructor
  eq!: (column: string, value: any) => SupabaseChainMock

  neq(column: string, value: any): SupabaseChainMock {
    this.ctx.filters[`${column}_neq`] = value
    return this
  }

  gt(column: string, value: any): SupabaseChainMock {
    this.ctx.filters[`${column}_gt`] = value
    return this
  }

  gte(column: string, value: any): SupabaseChainMock {
    this.ctx.filters[`${column}_gte`] = value
    return this
  }

  lt(column: string, value: any): SupabaseChainMock {
    this.ctx.filters[`${column}_lt`] = value
    return this
  }

  lte(column: string, value: any): SupabaseChainMock {
    this.ctx.filters[`${column}_lte`] = value
    return this
  }

  like(column: string, pattern: string): SupabaseChainMock {
    this.ctx.filters[`${column}_like`] = pattern
    return this
  }

  ilike(column: string, pattern: string): SupabaseChainMock {
    this.ctx.filters[`${column}_ilike`] = pattern
    return this
  }

  is(column: string, value: any): SupabaseChainMock {
    this.ctx.filters[`${column}_is`] = value
    return this
  }

  in(column: string, values: any[]): SupabaseChainMock {
    this.ctx.filters[`${column}_in`] = values
    return this
  }

  contains(column: string, value: any): SupabaseChainMock {
    this.ctx.filters[`${column}_contains`] = value
    return this
  }

  or(filter: string): SupabaseChainMock {
    this.ctx.filters._or = filter
    return this
  }

  and(filter: string): SupabaseChainMock {
    this.ctx.filters._and = filter
    return this
  }

  // Methods are now own properties defined in constructor
  order!: (column: string, options?: { ascending?: boolean }) => SupabaseChainMock
  limit!: (count: number) => SupabaseChainMock

  range(from: number, to: number): SupabaseChainMock {
    this.ctx.limit = to - from + 1
    return this
  }

  // Methods are now own properties defined in constructor
  single!: () => Promise<SupabaseMockData>
  maybeSingle!: () => Promise<SupabaseMockData>

  then<TResult1 = SupabaseMockData, TResult2 = never>(
    onfulfilled?: ((value: SupabaseMockData) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    this.logDebug('then() called', {
      operation: this.ctx.operation,
      table: this.ctx.table,
      executed: this.ctx.executed,
    })
    
    // STRICT MODE: Fail-fast if operation is null (premature await)
    if (!this.ctx.operation && !this.ctx.executed) {
      globalDebugState.awaitWithoutOperation++
      const stack = new Error('[SupabaseMock] awaited without operation').stack
      this.ctx.debugAwaitStack = stack
      
      // In strict mode, throw to surface the exact caller
      if (process.env.SUPABASE_MOCK_STRICT === '1') {
        const error = new Error(
          `SupabaseQueryMock awaited without calling select/insert/update/delete. ` +
          `Table: ${this.ctx.table || 'unknown'}. ` +
          `Select access calls: ${globalDebugState.selectAccessCalls}, ` +
          `Select invoke calls: ${globalDebugState.selectInvokeCalls}. ` +
          `Stack: ${stack}`
        )
        return Promise.reject(error).then(onfulfilled, onrejected) as any
      }
      
      // Non-strict: log and return default (for backward compatibility)
      this.logDebug('No operation set, returning default response')
      return Promise.resolve(this.defaultResponse).then(onfulfilled, onrejected)
    }
    
    const promise = this.execute()
    return promise.then(onfulfilled, onrejected)
  }

  catch<TResult = never>(
    onrejected?: ((reason: any) => TResult | PromiseLike<TResult>) | null
  ): Promise<SupabaseMockData | TResult> {
    const promise = this.execute()
    return promise.catch(onrejected)
  }
}

/**
 * Create a Supabase query chain mock
 * 
 * @param defaultResponse Default response for queries
 * @param customHandlers Custom handlers for specific operations
 */
export function createSupabaseChainMock(
  defaultResponse: SupabaseMockData = { data: [], error: null },
  customHandlers?: {
    insert?: (table: string, values: any) => SupabaseMockData
    update?: (table: string, values: any, filters: any) => SupabaseMockData
    delete?: (table: string, filters: any) => SupabaseMockData
    select?: (table: string, columns?: string, filters?: any) => SupabaseMockData
  }
): SupabaseChainMock {
  const mock = new SupabaseQueryMock(defaultResponse, customHandlers)
  
  // Create a proxy that wraps all methods with vi.fn while preserving 'this' context
  const wrapped: any = {}
  const methods = [
    'from', 'insert', 'update', 'upsert', 'delete', 'select',
    'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'is', 'in', 'contains',
    'or', 'and', 'order', 'limit', 'range', 'single', 'maybeSingle', 'then', 'catch'
  ]
  
  // Store reference to wrapped for returning in chain methods
  const self = wrapped
  
  methods.forEach(method => {
    // Use arrow function to preserve 'this' context
    // IMPORTANT: Access the method directly from mock (works for both own properties and prototype)
    const originalMethod = (mock as any)[method]
    if (typeof originalMethod === 'function') {
      wrapped[method] = vi.fn((...args: any[]) => {
        const result = originalMethod.apply(mock, args)
        // If method returns 'this' (the mock instance), return wrapped instead for chaining
        if (result === mock) {
          return self
        }
        // For single()/maybeSingle(), return the promise directly
        return result
      })
    } else {
      // If method doesn't exist, create a no-op
      wrapped[method] = vi.fn(() => self)
    }
  })
  
  // Make it thenable - this allows await to work
  Object.setPrototypeOf(wrapped, Promise.prototype)
  Object.defineProperty(wrapped, Symbol.toStringTag, { value: 'Promise' })
  
  return wrapped as SupabaseChainMock
}

/**
 * Create a Supabase client mock
 */
export function createSupabaseClientMock(
  defaultResponse: SupabaseMockData = { data: [], error: null },
  customHandlers?: Parameters<typeof createSupabaseChainMock>[1]
) {
  // Create from() function that returns exact instance (no cloning/wrapping that strips methods)
  const fromFn = (table: string) => {
    // Create a fresh chain instance for each from() call
    const chain = createSupabaseChainMock(defaultResponse, customHandlers)
    // Call from() to set table and return the chain instance itself
    // from() sets the table and returns this, so we get the chain back
    return chain.from(table)
  }
  
  return {
    from: vi.fn(fromFn),
    auth: {
      getUser: vi.fn(() => Promise.resolve({ data: { user: { id: 'test-user-id' } }, error: null })),
      getSession: vi.fn(() => Promise.resolve({ data: { session: null }, error: null })),
    },
  }
}

// Export debug state for tests
export function getSupabaseMockDebugState() {
  return { ...globalDebugState }
}

export function resetSupabaseMockDebugState() {
  globalDebugState.selectAccessCalls = 0
  globalDebugState.selectInvokeCalls = 0
  globalDebugState.awaitWithoutOperation = 0
}
