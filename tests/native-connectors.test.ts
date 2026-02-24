/**
 * PHASE 8: Native Connectors Tests
 * 
 * Tests for Microsoft 365, GitHub, and Shopify native connectors
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { Microsoft365Connector } from '../lib/connectors/native/microsoft-365'
import { GitHubConnector } from '../lib/connectors/native/github'
import { ShopifyConnector } from '../lib/connectors/native/shopify'
import { connectorRegistry } from '../lib/connectors/registry'

// Mock dependencies with full chain support
vi.mock('../lib/supabase/server', () => {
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
      single: vi.fn(() => Promise.resolve({
        data: {
          access_token: 'mock_access_token',
          refresh_token: 'mock_refresh_token',
          expires_at: new Date(Date.now() + 3600 * 1000).toISOString(),
          metadata: { shop_domain: 'test-shop.myshopify.com' },
        },
        error: null,
      })),
      maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
      then: vi.fn((resolve) => Promise.resolve({ data: [], error: null }).then(resolve)),
      catch: vi.fn((reject) => Promise.resolve({ data: [], error: null }).catch(reject)),
    }
    return chain
  }
  
  const deleteUpdateChain: any = {
    eq: vi.fn(() => deleteUpdateChain),
    neq: vi.fn(() => deleteUpdateChain),
    gt: vi.fn(() => deleteUpdateChain),
    gte: vi.fn(() => deleteUpdateChain),
    lt: vi.fn(() => deleteUpdateChain),
    lte: vi.fn(() => deleteUpdateChain),
    like: vi.fn(() => deleteUpdateChain),
    ilike: vi.fn(() => deleteUpdateChain),
    is: vi.fn(() => deleteUpdateChain),
    in: vi.fn(() => deleteUpdateChain),
    contains: vi.fn(() => deleteUpdateChain),
    or: vi.fn(() => deleteUpdateChain),
    and: vi.fn(() => deleteUpdateChain),
    then: vi.fn((resolve) => Promise.resolve({ data: null, error: null }).then(resolve)),
    catch: vi.fn((reject) => Promise.resolve({ data: null, error: null }).catch(reject)),
  }
  
  const queryChain = createThenableChain()
  queryChain.update = vi.fn(() => deleteUpdateChain)
  queryChain.delete = vi.fn(() => deleteUpdateChain)
  
  return {
    createClient: vi.fn(async () => ({
      from: vi.fn(() => queryChain),
    })),
  }
})

// Mock fetch
global.fetch = vi.fn()

describe('PHASE 8: Native Connectors', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Microsoft 365 Connector', () => {
    const connector = new Microsoft365Connector()

    it('should have correct capabilities', () => {
      const capabilities = connector.listCapabilities()
      expect(capabilities.length).toBeGreaterThan(0)
      expect(capabilities.some(c => c.id === 'send_email')).toBe(true)
      expect(capabilities.some(c => c.id === 'create_event')).toBe(true)
      expect(capabilities.some(c => c.id === 'upload_file')).toBe(true)
    })

    it('should send email', async () => {
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: 'msg-123',
          messageId: '<message-id>',
          webLink: 'https://outlook.live.com/mail/0/msg-123',
        }),
      } as Response)

      const result = await connector.runAction('test-user', 'send_email', {
        to: ['test@example.com'],
        subject: 'Test Email',
        body: 'Test body',
      })

      expect(result.success).toBe(true)
      expect(result.result).toBeDefined()
      expect(result.proof).toBeDefined()
      expect(result.proof?.externalId).toBe('msg-123')
    })

    it('should create calendar event', async () => {
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: 'event-123',
          webLink: 'https://outlook.live.com/calendar/0/event-123',
        }),
      } as Response)

      const result = await connector.runAction('test-user', 'create_event', {
        subject: 'Test Event',
        start: new Date().toISOString(),
        end: new Date(Date.now() + 3600 * 1000).toISOString(),
      })

      expect(result.success).toBe(true)
      expect(result.result).toBeDefined()
      expect(result.proof).toBeDefined()
    })

    it('should handle errors gracefully', async () => {
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: false,
        json: async () => ({
          error: { message: 'Invalid request' },
        }),
      } as Response)

      const result = await connector.runAction('test-user', 'send_email', {
        to: ['test@example.com'],
        subject: 'Test',
        body: 'Test',
      })

      expect(result.success).toBe(false)
      expect(result.error).toBeDefined()
    })
  })

  describe('GitHub Connector', () => {
    const connector = new GitHubConnector()

    it('should have correct capabilities', () => {
      const capabilities = connector.listCapabilities()
      expect(capabilities.length).toBeGreaterThan(0)
      expect(capabilities.some(c => c.id === 'create_repository')).toBe(true)
      expect(capabilities.some(c => c.id === 'create_issue')).toBe(true)
      expect(capabilities.some(c => c.id === 'create_pull_request')).toBe(true)
    })

    it('should create repository', async () => {
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: 123456,
          full_name: 'test-user/test-repo',
          html_url: 'https://github.com/test-user/test-repo',
          clone_url: 'https://github.com/test-user/test-repo.git',
        }),
      } as Response)

      const result = await connector.runAction('test-user', 'create_repository', {
        name: 'test-repo',
        description: 'Test repository',
      })

      expect(result.success).toBe(true)
      expect(result.result).toBeDefined()
      expect(result.result.fullName).toBe('test-user/test-repo')
      expect(result.proof).toBeDefined()
    })

    it('should create issue', async () => {
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: 789,
          number: 1,
          html_url: 'https://github.com/test-user/test-repo/issues/1',
        }),
      } as Response)

      const result = await connector.runAction('test-user', 'create_issue', {
        owner: 'test-user',
        repo: 'test-repo',
        title: 'Test Issue',
        body: 'Test body',
      })

      expect(result.success).toBe(true)
      expect(result.result).toBeDefined()
      expect(result.result.number).toBe(1)
      expect(result.proof).toBeDefined()
    })

    it('should create pull request', async () => {
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: 456,
          number: 2,
          html_url: 'https://github.com/test-user/test-repo/pull/2',
        }),
      } as Response)

      const result = await connector.runAction('test-user', 'create_pull_request', {
        owner: 'test-user',
        repo: 'test-repo',
        title: 'Test PR',
        head: 'feature-branch',
        base: 'main',
      })

      expect(result.success).toBe(true)
      expect(result.result).toBeDefined()
      expect(result.result.number).toBe(2)
      expect(result.proof).toBeDefined()
    })
  })

  describe('Shopify Connector', () => {
    const connector = new ShopifyConnector()

    it('should have correct capabilities', () => {
      const capabilities = connector.listCapabilities()
      expect(capabilities.length).toBeGreaterThan(0)
      expect(capabilities.some(c => c.id === 'create_product')).toBe(true)
      expect(capabilities.some(c => c.id === 'create_order')).toBe(true)
      expect(capabilities.some(c => c.id === 'create_customer')).toBe(true)
    })

    it('should create product', async () => {
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          product: {
            id: 12345,
            admin_graphql_api_id: 'gid://shopify/Product/12345',
            handle: 'test-product',
          },
        }),
      } as Response)

      const result = await connector.runAction('test-user', 'create_product', {
        title: 'Test Product',
        bodyHtml: '<p>Test description</p>',
      })

      expect(result.success).toBe(true)
      expect(result.result).toBeDefined()
      expect(result.result.id).toBe(12345)
      expect(result.proof).toBeDefined()
    })

    it('should create order', async () => {
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          order: {
            id: 67890,
            order_number: 1001,
            name: '#1001',
            admin_graphql_api_id: 'gid://shopify/Order/67890',
          },
        }),
      } as Response)

      const result = await connector.runAction('test-user', 'create_order', {
        lineItems: [
          { variantId: 111, quantity: 1 },
        ],
        email: 'customer@example.com',
      })

      expect(result.success).toBe(true)
      expect(result.result).toBeDefined()
      expect(result.result.orderNumber).toBe(1001)
      expect(result.proof).toBeDefined()
    })

    it('should create customer', async () => {
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          customer: {
            id: 999,
            admin_graphql_api_id: 'gid://shopify/Customer/999',
          },
        }),
      } as Response)

      const result = await connector.runAction('test-user', 'create_customer', {
        email: 'customer@example.com',
        firstName: 'John',
        lastName: 'Doe',
      })

      expect(result.success).toBe(true)
      expect(result.result).toBeDefined()
      expect(result.result.id).toBe(999)
      expect(result.proof).toBeDefined()
    })
  })

  describe('Connector Registry', () => {
    it('should register native connectors', () => {
      const microsoft365 = connectorRegistry.get('microsoft365')
      const github = connectorRegistry.get('github')
      const shopify = connectorRegistry.get('shopify')

      expect(microsoft365).toBeDefined()
      expect(github).toBeDefined()
      expect(shopify).toBeDefined()
    })

    it('should find connector for action', async () => {
      // Mock health check to return healthy
      const connector = connectorRegistry.get('microsoft365')
      if (connector) {
        vi.spyOn(connector, 'healthCheck').mockResolvedValue({ healthy: true })

        const result = await connectorRegistry.findConnectorForAction('send_email', 'test-user')
        expect(result.connector).toBeDefined()
      }
    })

    it('should fallback to browser connector when native not available', async () => {
      const result = await connectorRegistry.findConnectorForAction('unknown_action', 'test-user')
      expect(result.connector.id).toBe('browser')
      expect(result.isFallback).toBe(true)
    })
  })

  describe('Integration', () => {
    it('should handle complete workflow', async () => {
      // Test Microsoft 365 email workflow
      const connector = connectorRegistry.get('microsoft365')
      if (connector) {
        vi.spyOn(connector, 'healthCheck').mockResolvedValue({ healthy: true })
        vi.mocked(global.fetch).mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            id: 'msg-123',
            messageId: '<message-id>',
            webLink: 'https://outlook.live.com/mail/0/msg-123',
          }),
        } as Response)

        const result = await connector.runAction('test-user', 'send_email', {
          to: ['test@example.com'],
          subject: 'Test',
          body: 'Test body',
        })

        expect(result.success).toBe(true)
        expect(result.proof).toBeDefined()
        expect(result.proof?.externalLink).toBeDefined()
      }
    })
  })
})
