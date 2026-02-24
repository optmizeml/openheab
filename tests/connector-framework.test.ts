/**
 * PHASE 6: Connector Framework & Reliability Tests
 * 
 * Tests for connector health monitoring, token management, multi-account support,
 * capability contracts, and enhanced proof bundles.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  performConnectorHealthCheck,
  getConnectorHealthMetrics,
  ConnectorErrorCode,
} from '../lib/connectors/connector-health'
import {
  refreshOAuthToken,
  isTokenExpired,
  hasRequiredScopes,
  detectRevokedScopes,
} from '../lib/connectors/token-management'
import {
  addConnectorAccount,
  getConnectorAccounts,
  getDefaultAccount,
  setDefaultAccount,
  removeConnectorAccount,
} from '../lib/connectors/multi-account'
import {
  generateDryRunPreview,
  comparePreviewWithResult,
} from '../lib/connectors/capability-contracts'
import {
  generateEnhancedProofBundle,
  verifyProofBundleIntegrity,
} from '../lib/connectors/proof-bundles'
import { BaseConnector } from '../lib/connectors/base-connector'
import { ConnectorCapability, ConnectorProof } from '../lib/connectors/types'

// Mock dependencies with full chain support
vi.mock('../lib/supabase/server', () => {
  const createThenableChain = () => {
    const chain: any = {
      from: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      select: vi.fn(() => chain),
      update: vi.fn(() => chain),
      delete: vi.fn(() => chain),
      eq: vi.fn(() => chain), // Supports chaining .eq().eq()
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
    })),
  }
})

// Mock connector
class MockConnector extends BaseConnector {
  id = 'test-connector'
  type = 'oauth' as const
  name = 'Test Connector'
  description = 'Test connector for testing'
  capabilities: ConnectorCapability[] = [
    {
      id: 'test-action',
      name: 'test_action',
      description: 'Test action',
      inputSchema: {
        type: 'object',
        properties: {
          message: { type: 'string' },
        },
        required: ['message'],
      },
      outputSchema: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
        },
      },
      riskLevel: 'low',
      requiresApproval: false,
    },
  ]

  async connect() {
    return { success: true }
  }

  async healthCheck() {
    return { healthy: true }
  }

  async runAction(userId: string, action: string, payload: any) {
    return {
      success: true,
      result: { success: true },
      proof: {
        actionId: 'test-action-id',
        timestamp: new Date().toISOString(),
        action: 'test_action',
        payload: { message: 'test' },
        result: { success: true },
      },
    }
  }

  async getProof() {
    return null
  }

  async disconnect() {
    return { success: true }
  }
}

describe('PHASE 6: Connector Framework & Reliability', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Connector Health Monitoring', () => {
    it('should perform health check on connector', async () => {
      const connector = new MockConnector()
      const healthCheck = await performConnectorHealthCheck(connector, 'test-user')

      expect(healthCheck).toHaveProperty('connectorId')
      expect(healthCheck).toHaveProperty('userId')
      expect(healthCheck).toHaveProperty('healthy')
      expect(healthCheck).toHaveProperty('status')
      expect(healthCheck).toHaveProperty('lastCheck')
    })

    it('should detect token expired error', async () => {
      const connector = new MockConnector()
      connector.healthCheck = vi.fn().mockResolvedValue({
        healthy: false,
        error: 'Token expired',
      })

      const healthCheck = await performConnectorHealthCheck(connector, 'test-user')

      expect(healthCheck.healthy).toBe(false)
      expect(healthCheck.errorCode).toBe(ConnectorErrorCode.TOKEN_EXPIRED)
    })

    it('should get connector health metrics', async () => {
      const metrics = await getConnectorHealthMetrics('test-connector', 'test-user')

      expect(metrics).toHaveProperty('connectorId')
      expect(metrics).toHaveProperty('userId')
      expect(metrics).toHaveProperty('totalChecks')
      expect(metrics).toHaveProperty('healthyChecks')
      expect(metrics).toHaveProperty('unhealthyChecks')
      expect(metrics).toHaveProperty('autoRepairs')
    })
  })

  describe('Token Management', () => {
    it('should check if token is expired', () => {
      const expired = isTokenExpired(new Date(Date.now() - 1000).toISOString())
      expect(expired).toBe(true)

      const notExpired = isTokenExpired(new Date(Date.now() + 3600000).toISOString())
      expect(notExpired).toBe(false)
    })

    it('should check if required scopes are present', () => {
      const hasScopes = hasRequiredScopes(
        ['read', 'write', 'admin'],
        ['read', 'write']
      )
      expect(hasScopes).toBe(true)

      const missingScopes = hasRequiredScopes(
        ['read'],
        ['read', 'write']
      )
      expect(missingScopes).toBe(false)
    })

    it('should detect revoked scopes', async () => {
      const result = await detectRevokedScopes(
        'test-user',
        'test-connector',
        'google',
        ['read', 'write']
      )

      expect(result).toHaveProperty('revoked')
      expect(result).toHaveProperty('missingScopes')
      expect(Array.isArray(result.missingScopes)).toBe(true)
    })
  })

  describe('Multi-Account Support', () => {
    it('should add connector account', async () => {
      const { createClient } = await import('../lib/supabase/server')
      const mockSupabase = await createClient() as any
      const queryChain = mockSupabase.from()
      
      // Mock: no existing accounts (first account = default)
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => 
        Promise.resolve({ data: [], error: null }).then(resolve)
      )
      
      // Mock: insert returns new account
      queryChain.single.mockResolvedValueOnce({
        data: { id: 'account-123' },
        error: null,
      })
      
      const result = await addConnectorAccount(
        'test-user',
        'test-connector',
        'Account 1',
        'account1@example.com'
      )

      expect(result.success).toBe(true)
      expect(result.accountId).toBeDefined()
    })

    it('should get connector accounts', async () => {
      const accounts = await getConnectorAccounts('test-user', 'test-connector')

      expect(Array.isArray(accounts)).toBe(true)
    })

    it('should get default account', async () => {
      const account = await getDefaultAccount('test-user', 'test-connector')

      // May be null if no accounts exist
      expect(account === null || typeof account === 'object').toBe(true)
    })

    it('should set default account', async () => {
      const result = await setDefaultAccount('test-user', 'test-connector', 'account-id')

      expect(result.success).toBe(true)
    })

    it('should remove connector account', async () => {
      const { createClient } = await import('../lib/supabase/server')
      const mockSupabase = await createClient() as any
      const queryChain = mockSupabase.from()
      
      // Mock: get account to check if default
      queryChain.single.mockResolvedValueOnce({
        data: { is_default: false, connector_id: 'test-connector' },
        error: null,
      })
      
      // Mock: delete chain
      const deleteChain: any = {
        eq: vi.fn(() => deleteChain),
        then: vi.fn((resolve: (value: any) => void) => 
          Promise.resolve({ data: [], error: null }).then(resolve)
        ),
      }
      queryChain.delete = vi.fn(() => deleteChain)
      
      const result = await removeConnectorAccount('test-user', 'account-id')

      expect(result.success).toBe(true)
    })
  })

  describe('Capability Contracts & Dry-Run Previews', () => {
    it('should generate dry-run preview', async () => {
      const capability: ConnectorCapability = {
        id: 'test-action',
        name: 'test_action',
        description: 'Test action',
        inputSchema: {
          type: 'object',
          properties: {
            message: { type: 'string' },
          },
          required: ['message'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
          },
        },
        riskLevel: 'low',
        requiresApproval: false,
      }

      const preview = await generateDryRunPreview(
        capability,
        { message: 'test' },
        'test-connector'
      )

      expect(preview).toHaveProperty('contract')
      expect(preview).toHaveProperty('input')
      expect(preview).toHaveProperty('preview')
      expect(preview.preview).toHaveProperty('action')
      expect(preview.preview).toHaveProperty('payload')
      expect(preview.preview).toHaveProperty('riskAssessment')
      expect(preview.preview.riskAssessment).toHaveProperty('level')
      expect(preview.preview.riskAssessment).toHaveProperty('reasons')
    })

    it('should compare preview with result', () => {
      const preview = {
        contract: {} as any,
        input: { message: 'test' },
        preview: {
          action: 'test_action',
          payload: { message: 'test' },
          riskAssessment: { level: 'low' as const, reasons: [] },
          requiresApproval: false,
        },
        proofPreview: {
          actionId: 'preview-id',
          timestamp: new Date().toISOString(),
          action: 'test_action',
          payload: { message: 'test' },
          expectedResult: { success: true },
        },
      }

      const actualResult = { success: true }
      const comparison = comparePreviewWithResult(preview, actualResult)

      expect(comparison).toHaveProperty('matches')
      expect(comparison).toHaveProperty('differences')
      expect(Array.isArray(comparison.differences)).toBe(true)
    })
  })

  describe('Enhanced Proof Bundles', () => {
    it('should generate enhanced proof bundle', () => {
      const proof: ConnectorProof = {
        actionId: 'test-action-id',
        timestamp: new Date().toISOString(),
        action: 'test_action',
        payload: { message: 'test' },
        result: { success: true },
        externalId: 'external-123',
        externalLink: 'https://example.com/resource/123',
      }

      const enhanced = generateEnhancedProofBundle(proof, {
        connectorId: 'test-connector',
        connectorType: 'oauth',
        accountId: 'account-1',
        accountName: 'Account 1',
      })

      expect(enhanced).toHaveProperty('connectorId')
      expect(enhanced).toHaveProperty('connectorType')
      expect(enhanced).toHaveProperty('accountId')
      expect(enhanced).toHaveProperty('verifiableAnchors')
      expect(enhanced).toHaveProperty('auditTrail')
      expect(Array.isArray(enhanced.verifiableAnchors)).toBe(true)
      expect(enhanced.verifiableAnchors.length).toBeGreaterThan(0)
      expect(Array.isArray(enhanced.auditTrail)).toBe(true)
    })

    it('should verify proof bundle integrity', () => {
      const proof: EnhancedConnectorProof = {
        actionId: 'test-action-id',
        timestamp: new Date().toISOString(),
        action: 'test_action',
        payload: { message: 'test' },
        result: { success: true },
        connectorId: 'test-connector',
        connectorType: 'oauth',
        verifiableAnchors: [
          {
            type: 'timestamp',
            label: 'Action Timestamp',
            value: new Date().toISOString(),
          },
          {
            type: 'id',
            label: 'Action ID',
            value: 'test-action-id',
          },
        ],
        auditTrail: [
          {
            timestamp: new Date().toISOString(),
            event: 'Action executed',
          },
        ],
      }

      const verification = verifyProofBundleIntegrity(proof)

      expect(verification).toHaveProperty('valid')
      expect(verification).toHaveProperty('issues')
      expect(Array.isArray(verification.issues)).toBe(true)
    })
  })

  describe('Integration', () => {
    it('should handle complete connector workflow', async () => {
      // 1. Health check
      const connector = new MockConnector()
      const healthCheck = await performConnectorHealthCheck(connector, 'test-user')
      expect(healthCheck).toBeDefined()

      // 2. Add account
      const { createClient } = await import('../lib/supabase/server')
      const mockSupabase = await createClient() as any
      const queryChain = mockSupabase.from()
      
      // Reset mocks for this test
      vi.clearAllMocks()
      
      // Mock: no existing accounts
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => 
        Promise.resolve({ data: [], error: null }).then(resolve)
      )
      
      // Mock: insert returns new account
      queryChain.single.mockResolvedValueOnce({
        data: { id: 'account-123' },
        error: null,
      })
      
      const accountResult = await addConnectorAccount(
        'test-user',
        'test-connector',
        'Test Account'
      )
      expect(accountResult.success).toBe(true)

      // 3. Generate dry-run preview
      const capability = connector.capabilities[0]
      const preview = await generateDryRunPreview(
        capability,
        { message: 'test' },
        'test-connector'
      )
      expect(preview).toBeDefined()

      // 4. Execute action (mock)
      const actionResult = await connector.runAction('test-user', 'test_action', {
        message: 'test',
      })
      expect(actionResult.success).toBe(true)

      // 5. Generate enhanced proof bundle
      if (actionResult.proof) {
        const enhanced = generateEnhancedProofBundle(actionResult.proof, {
          connectorId: 'test-connector',
          connectorType: 'oauth',
        })
        expect(enhanced).toBeDefined()

        // 6. Verify integrity
        const verification = verifyProofBundleIntegrity(enhanced)
        expect(verification.valid).toBe(true)
      }
    })
  })
})

// Type import for test
import type { EnhancedConnectorProof } from '../lib/connectors/proof-bundles'
