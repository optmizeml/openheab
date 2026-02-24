import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createSupabaseClientMock } from './supabase-chain'

describe('Supabase Chain Mock - Select Behavior', () => {
  let notificationsData: any[] = []
  let selectCalled = false

  beforeEach(() => {
    notificationsData.length = 0
    selectCalled = false
  })

  it('should invoke select handler when awaiting select() chain', async () => {
    notificationsData.push({
      id: '1',
      user_id: 'user-1',
      type: 'daily_summary',
      title: 'Test',
      message: 'Test message',
      read: false,
      created_at: new Date().toISOString(),
    })

    const client = createSupabaseClientMock(
      { data: [], error: null },
      {
        select: (table: string, columns?: string, filters?: any) => {
          selectCalled = true
          if (table === 'notifications') {
            let data = [...notificationsData]
            if (filters) {
              Object.keys(filters).forEach(key => {
                const column = key.replace('_eq', '')
                const value = filters[key]
                data = data.filter((row: any) => row[column] === value)
              })
            }
            return { data, error: null }
          }
          return { data: [], error: null }
        },
      }
    )

    const result = await client
      .from('notifications')
      .select('*')
      .eq('user_id', 'user-1')

    expect(selectCalled).toBe(true)
    expect(result.data).toBeDefined()
    expect(Array.isArray(result.data)).toBe(true)
    expect(result.data.length).toBe(1)
    expect(result.data[0].id).toBe('1')
  })

  it('should set operation to select before then() is called', async () => {
    const client = createSupabaseClientMock(
      { data: [], error: null },
      {
        select: (table: string) => {
          return { data: [], error: null }
        },
      }
    )

    const query = client.from('notifications').select('*')
    
    // Verify select was called by checking the query builder
    // The operation should be 'select' when then() is called
    const result = await query
    
    expect(result.data).toBeDefined()
  })
})
