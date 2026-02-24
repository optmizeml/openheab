/**
 * Universal chainable Supabase mock for tests.
 * Use this in any test that mocks Supabase to get consistent { data, error } shapes.
 *
 * Supports:
 *   from(table).select().eq().gte().lte().in().order().limit().maybeSingle() | .single()
 *   from(table).insert() | .update() | .upsert() | .delete()
 * All terminal methods return Promise<{ data: T | null, error: PostgresError | null }>.
 */

export type TableData = Record<string, Record<string, unknown>[]>

function filterRows(
  rows: Record<string, unknown>[],
  filters: { col: string; op: string; value: unknown }[]
): Record<string, unknown>[] {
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

type ChainOpts = { orderCol?: string; ascending?: boolean; limitNum?: number }

function buildChain(
  tableName: string,
  tables: TableData,
  filters: { col: string; op: string; value: unknown }[] = [],
  opts: ChainOpts = {}
) {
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
    eq: (col: string, value: unknown) => buildChain(tableName, tables, [...filters, { col, op: 'eq', value }], opts),
    neq: (col: string, value: unknown) => buildChain(tableName, tables, [...filters, { col, op: 'neq', value }], opts),
    gte: (col: string, value: unknown) => buildChain(tableName, tables, [...filters, { col, op: 'gte', value }], opts),
    lte: (col: string, value: unknown) => buildChain(tableName, tables, [...filters, { col, op: 'lte', value }], opts),
    in: (col: string, values: unknown[]) => buildChain(tableName, tables, [...filters, { col, op: 'in', value: values }], opts),
    or: (_pred: string) => chain,
    ilike: (_col: string, _pattern: string) => chain,
    like: (_col: string, _pattern: string) => chain,
    is: (col: string, value: unknown) => buildChain(tableName, tables, [...filters, { col, op: value === null ? 'eq' : 'eq', value }], opts),
    order: (col: string, orderOpts?: { ascending?: boolean }) =>
      buildChain(tableName, tables, filters, { ...opts, orderCol: col, ascending: orderOpts?.ascending !== false }),
    limit: (n: number) => buildChain(tableName, tables, filters, { ...opts, limitNum: n }),
    range: (_from: number, to: number) => buildChain(tableName, tables, filters, { ...opts, limitNum: to + 1 }),
    insert: (_payload: unknown) => Promise.resolve({ data: null, error: null }),
    update: (_payload: unknown) => ({ eq: () => Promise.resolve({ data: null, error: null }) }),
    upsert: (_payload: unknown) => Promise.resolve({ data: null, error: null }),
    delete: () => ({ eq: () => Promise.resolve({ data: null, error: null }) }),
    maybeSingle: () => Promise.resolve({ data: result[0] ?? null, error: null }),
    single: () =>
      Promise.resolve(
        result[0] != null ? { data: result[0], error: null } : { data: null, error: { message: 'PGRST116' } }
      ),
    then: (resolve: (v: { data: typeof result; error: null }) => void) =>
      Promise.resolve({ data: result, error: null }).then(resolve),
    catch: (reject: (e: unknown) => void) => Promise.resolve({ data: result, error: null }).catch(reject),
  }
  return chain
}

/**
 * Create a universal chainable Supabase mock. Use in tests that need deterministic table data.
 * Example:
 *   const supabase = createChainableSupabaseMock({ pack_definitions: [{ pack_code: 'ABC', title: 'Pack' }] })
 *   const { data } = await supabase.from('pack_definitions').select().eq('pack_code', 'ABC').single()
 */
export function createChainableSupabaseMock(tables: TableData = {}): any {
  const client = {
    from: (tableName: string) => buildChain(tableName, tables),
    auth: {
      getUser: () => Promise.resolve({ data: { user: { id: 'test-user-id' } }, error: null }),
      getSession: () => Promise.resolve({ data: { session: null }, error: null }),
    },
  }
  return client
}

// For more helpers (createQueryBuilder, makeSupabaseMock, createChain) see ./supabase-mock.ts
