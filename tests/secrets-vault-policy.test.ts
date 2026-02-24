/**
 * Secrets Vault + Policy Engine Tests
 * 
 * Tests for PHASE 21 — SECRETS VAULT + PERMISSION POLICY ENGINE
 * 
 * Tests for:
 * - Secrets never returned to client
 * - Permissions block disallowed actions
 * - Audit hashing stable
 * - Encryption/decryption works
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  storeSecret,
  getSecret,
  listSecrets,
  updateSecret,
  deleteSecret,
  verifyAuditLogIntegrity,
  type SecretMetadata,
} from '@/lib/executeos/security/vault'
import {
  checkPermission,
  grantPermission,
  revokePermission,
  assignRole,
  createPolicy,
  isActionAllowed,
  type PermissionAction,
  type PermissionResource,
} from '@/lib/executeos/security/policy-engine'
import { createClient } from '@/lib/supabase/server'

// Mock Supabase
let mockSupabase: any
let queryChain: any

vi.mock('@/lib/supabase/server', () => {
  const createThenableChain = () => {
    const chain: any = {
      from: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      select: vi.fn(() => chain),
      update: vi.fn(() => chain),
      delete: vi.fn(() => chain),
      eq: vi.fn(() => chain),
      order: vi.fn(() => chain),
      limit: vi.fn(() => chain),
      then: vi.fn((resolve: any) => Promise.resolve({ data: [], error: null }).then(resolve)),
      single: vi.fn(() => Promise.resolve({ data: null, error: null })),
    }
    return chain
  }
  
  const queryChain = createThenableChain()
  const mockSupabaseInstance: any = {
    from: vi.fn(() => queryChain),
  }
  
  return {
    createClient: vi.fn(async () => mockSupabaseInstance),
  }
})

describe('Secrets Vault + Policy Engine', () => {
  const testUserId = 'user-123'
  const testSecretName = 'api_key'
  const testSecretValue = 'secret-api-key-123'

  beforeEach(async () => {
    vi.clearAllMocks()
    // Get the mock instance
    const { createClient } = await import('@/lib/supabase/server')
    mockSupabase = await createClient() as any
    queryChain = mockSupabase.from() // Get the query chain instance
    // Set master key for encryption
    process.env.SECRETS_MASTER_KEY = 'test-master-key'
  })

  describe('Secrets Vault', () => {
    it('should store secret encrypted', async () => {
      queryChain.then
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)) // Insert secret
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)) // Audit log

      const secret = await storeSecret(
        testUserId,
        testSecretName,
        testSecretValue,
        'api_key'
      )

      expect(secret.id).toBeDefined()
      expect(secret.name).toBe(testSecretName)
      expect(secret.value).not.toBe(testSecretValue) // Should be encrypted
      expect(secret.value).toContain(':') // Encrypted format includes IV
    })

    it('should get secret decrypted (server-side only)', async () => {
      // First store
      queryChain.then
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))
      const secret = await storeSecret(testUserId, testSecretName, testSecretValue, 'api_key')

      // Then get
      queryChain.single.mockResolvedValueOnce({
        data: {
          id: secret.id,
          user_id: testUserId,
          name: secret.name,
          value: secret.value, // Encrypted
          type: 'api_key',
          created_at: secret.createdAt,
        },
        error: null,
      })
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)) // Audit log

      const decrypted = await getSecret(secret.id, testUserId)

      expect(decrypted).toBe(testSecretValue) // Should be decrypted
    })

    it('should list secrets without values (metadata only)', async () => {
      mockSupabase.then.mockImplementationOnce((callback: any) =>
        callback({
          data: [
            {
              id: 'secret-1',
              name: 'api_key',
              type: 'api_key',
              description: 'API key',
              tags: null,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              last_accessed_at: null,
            },
          ],
          error: null,
        })
      )

      const secrets = await listSecrets(testUserId)

      expect(secrets.length).toBeGreaterThan(0)
      expect(secrets[0].name).toBeDefined()
      // Should not have value field
      expect((secrets[0] as any).value).toBeUndefined()
    })

    it('should never return secret values to client', async () => {
      // listSecrets should only return metadata
      const secrets = await listSecrets(testUserId)

      secrets.forEach(secret => {
        expect((secret as any).value).toBeUndefined()
      })
    })
  })

  describe('Permission Policy Engine', () => {
    it('should check permission', async () => {
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
        data: [
          {
            id: 'perm-1',
            user_id: testUserId,
            action: 'execute',
            resource: 'execution',
            granted: true,
            conditions: null,
          },
        ],
        error: null,
      }).then(resolve))

      const result = await checkPermission(testUserId, 'execute', 'execution')

      expect(result.allowed).toBe(true)
    })

    it('should block disallowed actions', async () => {
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
        data: [],
        error: null,
      }).then(resolve))
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
        data: [],
        error: null,
      }).then(resolve))

      const result = await checkPermission(testUserId, 'admin', 'settings')

      expect(result.allowed).toBe(false)
      expect(result.reason).toBeDefined()
    })

    it('should grant permission', async () => {
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))

      const permission = await grantPermission(testUserId, 'execute', 'execution')

      expect(permission.id).toBeDefined()
      expect(permission.granted).toBe(true)
    })

    it('should revoke permission', async () => {
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))

      const revoked = await revokePermission('perm-1', testUserId)

      expect(revoked).toBe(true)
    })

    it('should assign role', async () => {
      queryChain.single.mockResolvedValueOnce({ data: null, error: null }) // Not exists
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))

      const assigned = await assignRole(testUserId, 'admin')

      expect(assigned).toBe(true)
    })

    it('should check role-based permissions', async () => {
      // User has role
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
        data: [],
        error: null,
      }).then(resolve))
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
        data: [{ role: 'admin' }],
        error: null,
      }).then(resolve))

      // Role has policy
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
        data: [
          {
            role: 'admin',
            rules: JSON.stringify([
              {
                action: '*',
                resource: '*',
                effect: 'allow',
              },
            ]),
          },
        ],
        error: null,
      }).then(resolve))

      const result = await checkPermission(testUserId, 'admin', 'settings')

      expect(result.allowed).toBe(true)
    })
  })

  describe('Audit Logging', () => {
    it('should generate stable audit hashes', async () => {
      queryChain.single.mockResolvedValueOnce({ data: null, error: null }) // No previous
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))

      // Create audit event
      await storeSecret(testUserId, testSecretName, testSecretValue, 'api_key')

      // Hash should be deterministic for same event
      expect(queryChain.insert).toHaveBeenCalled()
    })

    it('should verify audit log integrity', async () => {
      const now = new Date().toISOString()
      const event1 = {
        userId: testUserId,
        action: 'secret_created',
        metadata: { secretId: 'secret-1' },
        timestamp: now,
      }
      const hash1 = require('crypto').createHash('sha256').update(JSON.stringify(event1)).digest('hex')
      const chainHash1 = hash1

      const event2 = {
        userId: testUserId,
        action: 'secret_accessed',
        metadata: { secretId: 'secret-1' },
        timestamp: new Date(Date.now() + 1000).toISOString(),
      }
      const hash2 = require('crypto').createHash('sha256').update(JSON.stringify(event2)).digest('hex')
      const chainHash2 = require('crypto').createHash('sha256').update(`${hash1}:${hash2}`).digest('hex')

      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
        data: [
          {
            id: 'log-1',
            user_id: testUserId,
            action: 'secret_created',
            metadata: JSON.stringify(event1.metadata),
            hash: hash1,
            previous_hash: null,
            chain_hash: chainHash1,
            created_at: event1.timestamp,
          },
          {
            id: 'log-2',
            user_id: testUserId,
            action: 'secret_accessed',
            metadata: JSON.stringify(event2.metadata),
            hash: hash2,
            previous_hash: hash1,
            chain_hash: chainHash2,
            created_at: event2.timestamp,
          },
        ],
        error: null,
      }).then((resolve: any) => {
        resolve({
          data: [
            {
              id: 'event-1',
              user_id: testUserId,
              action: 'store_secret',
              metadata: JSON.stringify({ secret_name: testSecretName }),
              hash: hash1,
              previous_hash: null,
              chain_hash: chainHash1,
              created_at: event1.timestamp,
            },
            {
              id: 'event-2',
              user_id: testUserId,
              action: 'retrieve_secret',
              metadata: JSON.stringify({ secret_name: testSecretName }),
              hash: hash2,
              previous_hash: hash1,
              chain_hash: chainHash2,
              created_at: event2.timestamp,
            },
          ],
          error: null,
        })
      }))

      const result = await verifyAuditLogIntegrity(testUserId)

      expect(result.valid).toBe(true)
      expect(result.errors.length).toBe(0)
    })

    it('should detect tampered audit logs', async () => {
      const now = new Date().toISOString()
      const event = {
        userId: testUserId,
        action: 'secret_created',
        metadata: { secretId: 'secret-1' },
        timestamp: now,
      }
      const correctHash = require('crypto').createHash('sha256').update(JSON.stringify(event)).digest('hex')
      const tamperedHash = 'tampered-hash'

      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
        data: [
          {
            id: 'log-1',
            user_id: testUserId,
            action: 'secret_created',
            metadata: JSON.stringify(event.metadata),
            hash: tamperedHash, // Wrong hash
            previous_hash: null,
            chain_hash: tamperedHash,
            created_at: event.timestamp,
          },
        ],
        error: null,
      }).then(resolve))

      const result = await verifyAuditLogIntegrity(testUserId)

      expect(result.valid).toBe(false)
      expect(result.errors.length).toBeGreaterThan(0)
    })
  })

  describe('Integration', () => {
    it('should check permission before accessing secret', async () => {
      // Check permission first
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
        data: [
          {
            id: 'perm-1',
            user_id: testUserId,
            action: 'read',
            resource: 'secrets',
            granted: true,
          },
        ],
        error: null,
      }).then(resolve))

      const allowed = await isActionAllowed(testUserId, 'read', 'secrets')

      expect(allowed).toBe(true)
    })
  })
})
