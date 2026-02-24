/**
 * Marketplace & Ecosystem Tests
 * 
 * Tests for PHASE 12 — MARKETPLACE & ECOSYSTEM
 * 
 * Tests for:
 * - Pack creation and publishing
 * - Pack verification
 * - Marketplace search
 * - Pack installation
 * - Reviews and ratings
 * - Revenue share
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  createPack,
  publishPack,
  verifyPack,
  searchPacks,
  installPack,
  reviewPack,
  getPack,
  getUserInstalledPacks,
  getAuthorRevenue,
} from '@/lib/executeos/marketplace'
// Mock Supabase - create mock inside factory to avoid hoisting issues
vi.mock('@/lib/supabase/server', () => {
  // Create a thenable chain for query operations
  const createThenableChain = () => {
    const chain: any = {
      from: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      select: vi.fn(() => chain),
      update: vi.fn(() => chain),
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
      then: vi.fn((resolve) => Promise.resolve({ data: [], error: null }).then(resolve)),
      catch: vi.fn((reject) => Promise.resolve({ data: [], error: null }).catch(reject)),
    }
    return chain
  }
  
  const queryChain = createThenableChain()
  
  // Create root mock - .from() returns the thenable chain
  const mockSupabase: any = {
    from: vi.fn(() => queryChain),
    insert: vi.fn(() => queryChain),
    select: vi.fn(() => queryChain),
    update: vi.fn(() => queryChain),
    delete: vi.fn(() => queryChain),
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
    single: vi.fn(() => Promise.resolve({ data: null, error: null })),
    maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
  }
  
  return {
    createClient: vi.fn(async () => {
      // Return Promise that resolves to mock (code uses await createClient())
      return mockSupabase
    }),
  }
})

// Get the mock instance for use in tests
let mockSupabase: any
let queryChain: any

describe('Marketplace & Ecosystem', () => {
  const testAuthorId = 'author-123'
  const testAuthorName = 'Test Author'
  const testPackId = 'pack-123'
  const testUserId = 'user-123'

  beforeEach(async () => {
    vi.clearAllMocks()
    // Get the mock instance
    const { createClient } = await import('@/lib/supabase/server')
    mockSupabase = await createClient() as any
    queryChain = mockSupabase.from() // Get the query chain instance
  })

  describe('Pack Creation', () => {
    it('should create pack', async () => {
      queryChain.then.mockImplementationOnce((resolve: any) => {
        return Promise.resolve({ data: [], error: null }).then(resolve)
      })

      const pack = await createPack(
        testAuthorId,
        testAuthorName,
        'Test Connector',
        'A test connector pack',
        'connector',
        'export default { ... }',
        { apiKey: 'string' }
      )

      expect(pack.id).toBeDefined()
      expect(pack.name).toBe('Test Connector')
      expect(pack.type).toBe('connector')
      expect(pack.status).toBe('draft')
      expect(pack.verification).toBe('unverified')
      expect(queryChain.insert).toHaveBeenCalled()
    })
  })

  describe('Pack Publishing', () => {
    it('should publish pack', async () => {
      queryChain.single.mockResolvedValueOnce({
        data: {
          id: testPackId,
          name: 'Test Pack',
          description: 'Test',
          type: 'connector',
          author_id: testAuthorId,
          author_name: testAuthorName,
          version: '1.0.0',
          status: 'draft',
          verification: 'unverified',
          category: '',
          tags: [],
          code: null,
          config: null,
          price: null,
          revenue_share: null,
          download_count: 0,
          rating: 0,
          review_count: 0,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          published_at: null,
        },
        error: null,
      })
      queryChain.then.mockImplementationOnce((resolve: any) => {
        return Promise.resolve({ data: [], error: null }).then(resolve)
      })

      const pack = await publishPack(testPackId, testAuthorId)

      expect(pack.status).toBe('pending_review')
    })

    it('should not publish pack if not owner', async () => {
      queryChain.single.mockResolvedValueOnce({
        data: null,
        error: { message: 'Not found' },
      })

      await expect(publishPack(testPackId, 'other-user')).rejects.toThrow('Pack not found or unauthorized')
    })
  })

  describe('Pack Verification', () => {
    it('should verify pack', async () => {
      queryChain.single.mockResolvedValueOnce({
        data: {
          id: testPackId,
          name: 'Test Pack',
          description: 'Test',
          type: 'connector',
          author_id: testAuthorId,
          author_name: testAuthorName,
          version: '1.0.0',
          status: 'pending_review',
          verification: 'unverified',
          category: '',
          tags: [],
          code: null,
          config: null,
          price: null,
          revenue_share: null,
          download_count: 0,
          rating: 0,
          review_count: 0,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          published_at: null,
        },
        error: null,
      })
      queryChain.then.mockImplementationOnce((resolve: any) => {
        return Promise.resolve({ data: [], error: null }).then(resolve)
      })

      const pack = await verifyPack(testPackId, true)

      expect(pack.verification).toBe('verified')
      expect(pack.status).toBe('approved')
    })
  })

  describe('Marketplace Search', () => {
    it('should search packs', async () => {
      queryChain.then.mockImplementationOnce((resolve: any) => {
        return Promise.resolve({
          data: [
            {
              id: testPackId,
              name: 'Email Connector',
              description: 'Connect to email',
              type: 'connector',
              author_id: testAuthorId,
              author_name: testAuthorName,
              version: '1.0.0',
              status: 'published',
              verification: 'verified',
              category: 'communication',
              tags: ['email', 'smtp'],
              code: null,
              config: null,
              price: 1000,
              revenue_share: 70,
              download_count: 100,
              rating: 4.5,
              review_count: 20,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              published_at: new Date().toISOString(),
            },
          ],
          error: null,
        }).then(resolve)
      })

      const packs = await searchPacks('email', 'connector', 'communication', 'verified')

      expect(packs.length).toBeGreaterThan(0)
      expect(packs[0].name).toContain('Email')
    })
  })

  describe('Pack Installation', () => {
    it('should install pack', async () => {
      queryChain.single.mockResolvedValueOnce({
        data: {
          id: testPackId,
          version: '1.0.0',
          status: 'published',
          download_count: 0,
          price: 0,
          revenue_share: null,
        },
        error: null,
      })
      queryChain.then
        .mockImplementationOnce((resolve: any) => Promise.resolve({ data: [], error: null }).then(resolve)) // Insert
        .mockImplementationOnce((resolve: any) => Promise.resolve({ data: [], error: null }).then(resolve)) // Update

      const installation = await installPack(testPackId, testUserId, { apiKey: 'test' })

      expect(installation.id).toBeDefined()
      expect(installation.packId).toBe(testPackId)
      expect(installation.userId).toBe(testUserId)
    })

    it('should record revenue share for paid packs', async () => {
      queryChain.single.mockResolvedValueOnce({
        data: {
          id: testPackId,
          version: '1.0.0',
          status: 'published',
          download_count: 0,
          price: 1000, // $10.00
          revenue_share: 70, // 70%
        },
        error: null,
      })
      queryChain.then
        .mockImplementationOnce((resolve: any) => Promise.resolve({ data: [], error: null }).then(resolve)) // Installation insert
        .mockImplementationOnce((resolve: any) => Promise.resolve({ data: [], error: null }).then(resolve)) // Revenue share insert
        .mockImplementationOnce((resolve: any) => Promise.resolve({ data: [], error: null }).then(resolve)) // Update

      await installPack(testPackId, testUserId)

      // Should have called insert twice (installation + revenue share)
      expect(queryChain.insert).toHaveBeenCalledTimes(2)
    })
  })

  describe('Pack Reviews', () => {
    it('should create review', async () => {
      queryChain.then
        .mockImplementationOnce((resolve: any) => Promise.resolve({ data: [], error: null }).then(resolve)) // Insert
        .mockImplementationOnce((resolve: any) => Promise.resolve({
          data: [
            { rating: 4 },
            { rating: 5 },
          ],
          error: null,
        }).then(resolve)) // Select ratings
        .mockImplementationOnce((resolve: any) => Promise.resolve({ data: [], error: null }).then(resolve)) // Update

      const review = await reviewPack(testPackId, testUserId, 5, 'Great pack!')

      expect(review.id).toBeDefined()
      expect(review.rating).toBe(5)
      expect(review.comment).toBe('Great pack!')
    })

    it('should reject invalid rating', async () => {
      await expect(reviewPack(testPackId, testUserId, 6)).rejects.toThrow('Rating must be between 1 and 5')
      await expect(reviewPack(testPackId, testUserId, 0)).rejects.toThrow('Rating must be between 1 and 5')
    })
  })

  describe('Pack Retrieval', () => {
    it('should get pack by ID', async () => {
      queryChain.single.mockResolvedValueOnce({
        data: {
          id: testPackId,
          name: 'Test Pack',
          description: 'Test',
          type: 'connector',
          author_id: testAuthorId,
          author_name: testAuthorName,
          version: '1.0.0',
          status: 'published',
          verification: 'verified',
          category: 'communication',
          tags: ['email'],
          code: 'export default {}',
          config: JSON.stringify({ apiKey: 'string' }),
          price: 1000,
          revenue_share: 70,
          download_count: 100,
          rating: 4.5,
          review_count: 20,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          published_at: new Date().toISOString(),
        },
        error: null,
      })

      const pack = await getPack(testPackId)

      expect(pack).not.toBeNull()
      expect(pack?.id).toBe(testPackId)
      expect(pack?.config).toEqual({ apiKey: 'string' })
    })
  })

  describe('User Installed Packs', () => {
    it('should get user installed packs', async () => {
      queryChain.then
        .mockImplementationOnce((resolve: any) => Promise.resolve({
            data: [{ pack_id: testPackId }],
            error: null,
          }).then(resolve)) // First query
        .mockImplementationOnce((resolve: any) => Promise.resolve({
            data: [
              {
                id: testPackId,
                name: 'Test Pack',
                description: 'Test',
                type: 'connector',
                author_id: testAuthorId,
                author_name: testAuthorName,
                version: '1.0.0',
                status: 'published',
                verification: 'verified',
                category: '',
                tags: [],
                code: null,
                config: null,
                price: null,
                revenue_share: null,
                download_count: 0,
                rating: 0,
                review_count: 0,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                published_at: null,
              },
            ],
            error: null,
          }).then(resolve)) // Second query

      const packs = await getUserInstalledPacks(testUserId)

      expect(packs.length).toBeGreaterThan(0)
      expect(packs[0].id).toBe(testPackId)
    })
  })

  describe('Revenue Share', () => {
    it('should get author revenue', async () => {
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => {
        return Promise.resolve({
          data: [
            {
              id: 'revenue-123',
              pack_id: testPackId,
              author_id: testAuthorId,
              amount: 700, // $7.00 (70% of $10.00)
              period: '2024-01',
              status: 'pending',
              created_at: new Date().toISOString(),
              paid_at: null,
            },
          ],
          error: null,
        }).then(resolve)
      })

      const revenue = await getAuthorRevenue(testAuthorId, '2024-01')

      expect(revenue.length).toBeGreaterThan(0)
      expect(revenue[0].amount).toBe(700)
      expect(revenue[0].period).toBe('2024-01')
    })
  })
})
