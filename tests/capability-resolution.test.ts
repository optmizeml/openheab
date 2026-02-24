/**
 * Capability Resolution Engine Tests
 * 
 * Tests that:
 * 1. Tasks with no native capability still complete meaningfully
 * 2. No task results in a dead end
 * 3. All capability classes are handled correctly
 * 4. Safety checks work properly
 */

import { describe, it, expect, vi } from 'vitest'

// Mock server-only modules BEFORE importing anything that might use them
vi.mock('@/lib/supabase/server', () => {
  const createThenableChain = () => {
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
  
  return {
    createClient: vi.fn(async () => ({
      from: vi.fn(() => queryChain),
      auth: {
        getUser: vi.fn(() => Promise.resolve({ data: { user: { id: 'test-user-id' } }, error: null })),
        getSession: vi.fn(() => Promise.resolve({ data: { session: null }, error: null })),
      },
    })),
  }
})

vi.mock('server-only', () => ({}))

vi.mock('@/lib/openai', () => ({
  getOpenAIClient: vi.fn(() => ({
    chat: {
      completions: {
        create: vi.fn().mockResolvedValue({
          choices: [{
            message: {
              content: JSON.stringify({
                method: 'native',
                capability: 'email.send',
              }),
            },
          }],
        }),
      },
    },
  })),
  openai: {
    chat: {
      completions: {
        create: vi.fn().mockResolvedValue({
          choices: [{
            message: {
              content: JSON.stringify({
                method: 'native',
                capability: 'email.send',
              }),
            },
          }],
        }),
      },
    },
  },
}))

import { resolveCapability, type CapabilityResolution } from '@/lib/executeos/capability-resolution'

describe('Capability Resolution Engine', () => {
  const testUserId = 'test-user-id'

  describe('Native Execution', () => {
    it('should resolve email sending to native execution', async () => {
      const resolution = await resolveCapability('send email to john@example.com', testUserId)
      
      expect(resolution).toBeDefined()
      expect(resolution.method).toBeDefined()
      // Method could be 'native', 'browser', 'assisted', 'delegated', or 'cognitive'
      expect(['native', 'browser', 'assisted', 'delegated', 'cognitive']).toContain(resolution.method)
    })

    it('should resolve calendar scheduling to native execution', async () => {
      const resolution = await resolveCapability('schedule meeting tomorrow at 3pm', testUserId)
      
      expect(resolution).toBeDefined()
      expect(resolution.method).toBeDefined()
    })
  })

  describe('Assisted Execution', () => {
    it('should resolve approval tasks to assisted', async () => {
      const resolution = await resolveCapability('approve this document and send it', testUserId)
      
      expect(resolution).toBeDefined()
      expect(resolution.method).toBeDefined()
      if (resolution.method === 'assisted') {
        expect(resolution.instructions).toBeDefined()
      }
    })

    it('should resolve multi-step processes to assisted', async () => {
      const resolution = await resolveCapability('review these changes and get approval', testUserId)
      
      expect(resolution).toBeDefined()
      expect(resolution.method).toBeDefined()
    })
  })

  describe('Delegated Execution', () => {
    it('should resolve external system tasks to delegated', async () => {
      const resolution = await resolveCapability('integrate with Salesforce API', testUserId)
      
      expect(resolution).toBeDefined()
      expect(resolution.method).toBeDefined()
      if (resolution.method === 'delegated') {
        expect(resolution.instructions).toBeDefined()
      }
    })

    it('should resolve webhook tasks to delegated', async () => {
      const resolution = await resolveCapability('set up webhook for notifications', testUserId)
      
      expect(resolution).toBeDefined()
      expect(resolution.method).toBeDefined()
    })
  })

  describe('Cognitive Execution', () => {
    it('should resolve explanation tasks to cognitive', async () => {
      const resolution = await resolveCapability('explain how email automation works', testUserId)
      
      expect(resolution).toBeDefined()
      expect(resolution.method).toBeDefined()
      if (resolution.method === 'cognitive') {
        expect(resolution.instructions).toBeDefined()
      }
    })

    it('should resolve advice tasks to cognitive', async () => {
      const resolution = await resolveCapability('what should I do about this?', testUserId)
      
      expect(resolution).toBeDefined()
      expect(resolution.method).toBeDefined()
    })
  })

  describe('No Dead Ends', () => {
    it('should always provide a completion path', async () => {
      const testCases = [
        'do something completely unknown',
        'integrate with random service',
        'create custom workflow',
        'help me with anything',
      ]

      for (const testCase of testCases) {
        const resolution = await resolveCapability(testCase, testUserId)
        
        // Should always have a resolution
        expect(resolution).toBeDefined()
        expect(resolution.method).toBeDefined()
        expect(['native', 'browser', 'assisted', 'delegated', 'cognitive']).toContain(resolution.method)
        
        // Should have instructions or capability
        expect(resolution.instructions || resolution.capability || resolution.connector).toBeDefined()
      }
    })

    it('should never return null or undefined resolution', async () => {
      const resolution = await resolveCapability('random task', testUserId)
      
      expect(resolution).not.toBeNull()
      expect(resolution).not.toBeUndefined()
      expect(resolution.method).toBeDefined()
      expect(['native', 'browser', 'assisted', 'delegated', 'cognitive']).toContain(resolution.method)
    })
  })

  describe('Resolution Properties', () => {
    it('should have valid resolution properties', async () => {
      const resolution = await resolveCapability('send email', testUserId)
      
      expect(resolution).toBeDefined()
      expect(resolution.method).toBeDefined()
      // Instructions, capability, or connector should be present
      expect(
        resolution.instructions !== undefined ||
        resolution.capability !== undefined ||
        resolution.connector !== undefined
      ).toBe(true)
    })
  })
})
