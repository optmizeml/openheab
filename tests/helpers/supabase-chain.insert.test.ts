import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createSupabaseClientMock } from './supabase-chain'

describe('Supabase Chain Mock - Insert Behavior', () => {
  let notificationsData: any[] = []

  beforeEach(() => {
    notificationsData.length = 0
  })

  it('should invoke insert handler when awaiting insert() directly', async () => {
    const client = createSupabaseClientMock(
      { data: [], error: null },
      {
        insert: (table: string, values: any) => {
          if (table === 'notifications') {
            const record = { id: values.id || '1', ...values }
            notificationsData.push(record)
            return { data: record, error: null }
          }
          return { data: values, error: null }
        },
      }
    )

    await client.from('notifications').insert({ id: '1', message: 'test' })

    expect(notificationsData.length).toBe(1)
    expect(notificationsData[0].id).toBe('1')
    expect(notificationsData[0].message).toBe('test')
  })

  it('should invoke insert handler when awaiting insert().select().single()', async () => {
    const client = createSupabaseClientMock(
      { data: [], error: null },
      {
        insert: (table: string, values: any) => {
          if (table === 'notifications') {
            const record = { id: values.id || '2', ...values }
            notificationsData.push(record)
            return { data: record, error: null }
          }
          return { data: values, error: null }
        },
      }
    )

    const result = await client
      .from('notifications')
      .insert({ id: '2', message: 'test2' })
      .select()
      .single()

    expect(notificationsData.length).toBe(1)
    expect(result.data).toBeDefined()
    expect(result.data.id).toBe('2')
    expect(result.error).toBeNull()
  })

  it('should invoke insert handler when using .then() explicitly', async () => {
    const client = createSupabaseClientMock(
      { data: [], error: null },
      {
        insert: (table: string, values: any) => {
          if (table === 'notifications') {
            const record = { id: values.id || '3', ...values }
            notificationsData.push(record)
            return { data: record, error: null }
          }
          return { data: values, error: null }
        },
      }
    )

    const result = await client
      .from('notifications')
      .insert({ id: '3', message: 'test3' })
      .then((r) => r)

    expect(notificationsData.length).toBe(1)
    expect(result.data).toBeDefined()
    expect(result.data.id).toBe('3')
  })

  it('should handle array inserts', async () => {
    const client = createSupabaseClientMock(
      { data: [], error: null },
      {
        insert: (table: string, values: any) => {
          if (table === 'notifications') {
            const rows = Array.isArray(values) ? values : [values]
            rows.forEach((row) => {
              const record = { id: row.id || `mock-${Date.now()}`, ...row }
              notificationsData.push(record)
            })
            return { data: rows, error: null }
          }
          return { data: values, error: null }
        },
      }
    )

    await client.from('notifications').insert([
      { id: '4', message: 'test4' },
      { id: '5', message: 'test5' },
    ])

    expect(notificationsData.length).toBe(2)
    expect(notificationsData[0].id).toBe('4')
    expect(notificationsData[1].id).toBe('5')
  })

  it('should be idempotent when awaited multiple times', async () => {
    const client = createSupabaseClientMock(
      { data: [], error: null },
      {
        insert: (table: string, values: any) => {
          if (table === 'notifications') {
            const record = { id: values.id || '6', ...values }
            notificationsData.push(record)
            return { data: record, error: null }
          }
          return { data: values, error: null }
        },
      }
    )

    const query = client.from('notifications').insert({ id: '6', message: 'test6' })
    
    // Await first time - should insert
    const result1 = await query
    expect(notificationsData.length).toBe(1)
    expect(result1.data.id).toBe('6')
    
    // Await second time - should return cached result, not insert again
    const result2 = await query
    expect(notificationsData.length).toBe(1) // Should still be 1, not 2
    expect(result2.data.id).toBe('6')
    expect(result1.data).toBe(result2.data) // Should be same reference
  })
})
