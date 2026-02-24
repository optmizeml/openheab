import { describe, it, expect, vi, beforeEach } from 'vitest'
import { acquireLock, releaseLock, isLocked, cleanupExpiredLocks } from '@/lib/utils/locks'
import { createSupabaseMock } from '@/tests/helpers/supabase-mock'

// Mock Supabase using the helper
const mockSupabase = createSupabaseMock()
// Get the query chain from the mock
const queryChain = mockSupabase.queryChain
const mockClient = mockSupabase.mockClient

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: (): any => mockClient,
}))

describe('Concurrency Locks', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // Reset the chain methods for each test
    const freshChain = createSupabaseMock()
    Object.assign(queryChain, freshChain)
    Object.assign(mockSupabase, freshChain)
  })

  describe('acquireLock', () => {
    it('should acquire lock successfully', async () => {
      // Mock cleanupExpiredLocks (delete().lt())
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => {
        return Promise.resolve({ data: null, error: null }).then(resolve)
      })
      
      // Mock insert().select().single()
      queryChain.single.mockResolvedValueOnce({
        data: { id: 'lock-123' },
        error: null,
      })

      const result = await acquireLock('user-123', 'orchestrator', 'user-123')

      expect(result.acquired).toBe(true)
      expect(result.lockId).toBe('lock-123')
      expect(queryChain.insert).toHaveBeenCalled()
    })

    it('should fail if lock already exists', async () => {
      // Mock cleanupExpiredLocks
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => {
        return Promise.resolve({ data: null, error: null }).then(resolve)
      })
      
      const error = new Error('duplicate key')
      ;(error as any).code = '23505'
      queryChain.single.mockRejectedValueOnce(error)

      const result = await acquireLock('user-123', 'orchestrator', 'user-123')

      expect(result.acquired).toBe(false)
      expect(result.error).toBeDefined()
    })

    it('should clean up expired locks before acquiring', async () => {
      // Mock cleanupExpiredLocks (delete().lt())
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => {
        return Promise.resolve({ data: null, error: null }).then(resolve)
      })
      
      // Mock insert().select().single()
      queryChain.single.mockResolvedValueOnce({
        data: { id: 'lock-123' },
        error: null,
      })

      await acquireLock('user-123', 'orchestrator', 'user-123')

      // Should call cleanup (delete with lt)
      expect(queryChain.delete).toHaveBeenCalled()
    })
  })

  describe('releaseLock', () => {
    it('should release lock by ID', async () => {
      // Mock delete().eq() chain - delete() returns deleteUpdateChain which has eq()
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => {
        return Promise.resolve({ data: null, error: null }).then(resolve)
      })

      await releaseLock('lock-123')

      // mockClient.from() is called, which returns queryChain
      expect(mockClient.from).toHaveBeenCalledWith('execution_locks')
      expect(queryChain.delete).toHaveBeenCalled()
      expect(queryChain.eq).toHaveBeenCalledWith('id', 'lock-123')
    })
  })

  describe('isLocked', () => {
    it('should return true if lock exists', async () => {
      // Mock cleanupExpiredLocks
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => {
        return Promise.resolve({ data: null, error: null }).then(resolve)
      })
      
      // Mock select().eq().eq().eq().single()
      queryChain.single.mockResolvedValueOnce({
        data: { id: 'lock-123' },
        error: null,
      })

      const locked = await isLocked('user-123', 'orchestrator', 'user-123')

      expect(locked).toBe(true)
    })

    it('should return false if lock does not exist', async () => {
      // Mock cleanupExpiredLocks
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => {
        return Promise.resolve({ data: null, error: null }).then(resolve)
      })
      
      queryChain.single.mockResolvedValueOnce({
        data: null,
        error: { code: 'PGRST116' }, // Not found
      })

      const locked = await isLocked('user-123', 'orchestrator', 'user-123')

      expect(locked).toBe(false)
    })
  })

  describe('cleanupExpiredLocks', () => {
    it('should delete expired locks', async () => {
      // Mock delete().lt() chain
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => {
        return Promise.resolve({ data: null, error: null }).then(resolve)
      })

      await cleanupExpiredLocks()

      // mockClient.from() is called, which returns queryChain
      expect(mockClient.from).toHaveBeenCalledWith('execution_locks')
      expect(queryChain.delete).toHaveBeenCalled()
      expect(queryChain.lt).toHaveBeenCalledWith('expires_at', expect.any(String))
    })
  })
})
