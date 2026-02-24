/**
 * No Dead End Disconnected Test
 * 
 * PHASE 3: Ensure no screen shows blocking disconnected state without fallback
 */

import { describe, it, expect, vi } from 'vitest'
import { determineFallback } from '@/lib/executeos/fallback-ladder'
import { selectOperator } from '@/lib/executeos/operator-selection'

// Mock Supabase BEFORE imports with full chain support
vi.mock('@/lib/supabase/server', () => {
  const createThenableChain = () => {
    const chain: any = {
      from: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      select: vi.fn(() => chain),
      update: vi.fn(() => chain),
      delete: vi.fn(() => chain),
      eq: vi.fn(() => chain), // Supports .eq().gt()
      neq: vi.fn(() => chain),
      gt: vi.fn(() => chain), // Supports .eq().gt()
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
      order: vi.fn(() => chain), // Supports .eq().gt().order()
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
    })),
  }
})

// Mock dependencies
vi.mock('../../lib/executeos/local-operator', () => ({
  checkLocalOperatorAvailable: vi.fn(() => Promise.resolve({
    available: false,
    connected: false,
    error: 'Local operator not available',
  })),
}))

vi.mock('@/lib/connectors', () => ({
  connectorRegistry: {
    getBrowserConnector: vi.fn(() => ({
      id: 'browser',
      listCapabilities: vi.fn(() => []),
    })),
  },
}))

describe('No Dead End Disconnected', () => {
  describe('Operator Selection', () => {
    it('should provide fallback when Local Operator disconnected for authenticated task', async () => {
      const selection = await selectOperator('gmail.send', 'send email to client', 'test-user')
      
      expect(selection.available).toBe(false)
      expect(selection.fallbackAvailable).toBe(true)
      expect(selection.fallbackOperator).toBeDefined()
      expect(selection.requiresUserAction).toBeDefined()
    })

    it('should use browser operator for public web tasks', async () => {
      const selection = await selectOperator('browser.submit', 'submit form on website', 'test-user')
      
      // Browser operator should be available for public web
      expect(selection.operator).toBe('browser_operator')
      // Even if not available, fallback should be provided
      if (!selection.available) {
        expect(selection.fallbackAvailable).toBe(true)
      }
    })

    it('should always provide fallback option', async () => {
      const selection = await selectOperator('email.send', 'send email', 'test-user')
      
      // Should always have fallback
      if (!selection.available) {
        expect(selection.fallbackAvailable).toBe(true)
        expect(selection.fallbackOperator).toBeDefined()
      }
    })
  })

  describe('Fallback Ladder', () => {
    it('should provide assisted fallback when Local Operator disconnected', async () => {
      const fallback = await determineFallback('gmail.send', 'test-user', 'send email')
      
      // When Local Operator is disconnected, product returns available: false with instructions to enable
      expect(fallback.method).toBeDefined()
      expect(fallback.instructions).toBeDefined()
      expect(['local_operator', 'assisted']).toContain(fallback.method)
    })

    it('should provide browser operator fallback for public web', async () => {
      const fallback = await determineFallback('browser.submit', 'test-user', 'submit form on website')
      
      expect(fallback.method).toBeDefined()
      expect(['browser_operator', 'assisted']).toContain(fallback.method)
    })
  })
})
