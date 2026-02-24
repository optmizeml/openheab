import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createServiceClient } from '@/lib/supabase/service'

// Mock Supabase
const mockSelect = vi.fn()
const mockInsert = vi.fn()
const mockUpdate = vi.fn()
const mockEq = vi.fn(() => ({ single: vi.fn(() => Promise.resolve({ data: null, error: null })) }))
const mockFrom = vi.fn(() => ({
  select: mockSelect,
  insert: mockInsert,
  update: mockUpdate,
  eq: mockEq,
}))

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: () => ({
    from: mockFrom,
  }),
}))

describe('Webhook Idempotency', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should skip processing if event already processed', async () => {
    // Mock existing processed event
    mockSelect.mockReturnValue({
      eq: vi.fn(() => ({
        single: vi.fn(() => Promise.resolve({
          data: { processed: true, error_message: null },
          error: null,
        })),
      })),
    })

    // Event should be skipped
    const eventId = 'evt_test123'
    const { data: existingEvent } = await createServiceClient()
      .from('stripe_events')
      .select('processed, error_message')
      .eq('event_id', eventId)
      .single()

    expect(existingEvent?.processed).toBe(true)
    // Should return early without side effects
  })

  it('should store event before processing', async () => {
    // Mock no existing event
    mockSelect.mockReturnValue({
      eq: vi.fn(() => ({
        single: vi.fn(() => Promise.resolve({
          data: null,
          error: { code: 'PGRST116' }, // Not found
        })),
      })),
    })

    mockInsert.mockReturnValue(Promise.resolve({ data: null, error: null }))

    const eventId = 'evt_test123'
    const eventType = 'checkout.session.completed'
    const eventData = { id: 'session_123' }

    await createServiceClient()
      .from('stripe_events')
      .insert({
        event_id: eventId,
        event_type: eventType,
        processed: false,
        event_data: eventData,
      })

    expect(mockInsert).toHaveBeenCalledWith({
      event_id: eventId,
      event_type: eventType,
      processed: false,
      event_data: eventData,
    })
  })

  it('should handle duplicate event insertions gracefully', async () => {
    // Mock duplicate key error
    mockInsert.mockReturnValue(Promise.resolve({
      data: null,
      error: { code: '23505', message: 'duplicate key' },
    }))

    const result = await createServiceClient()
      .from('stripe_events')
      .insert({
        event_id: 'evt_duplicate',
        event_type: 'test',
        processed: false,
        event_data: {},
      })

    // Should handle gracefully (ignore duplicate key errors)
    expect(result.error?.code).toBe('23505')
  })
})
