/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Secrets Tests
 * 
 * Tests for AEAD encryption/decryption and associated data binding.
 */

import { describe, it, expect, beforeEach } from 'vitest'
import {
  encryptConnectorSecret,
  decryptConnectorSecret,
  type AssociatedData,
} from '@/lib/execution-connectors/secrets'

describe('Connector Secrets', () => {
  beforeEach(() => {
    // Set test master key
    process.env.CONNECTOR_SECRETS_MASTER_KEY = 'test-master-key-32-chars-long!!'
  })

  describe('encryptConnectorSecret / decryptConnectorSecret', () => {
    it('should encrypt and decrypt successfully', async () => {
      const plaintext = 'test-access-token-12345'
      const associatedData: AssociatedData = {
        organizationId: 'org-123',
        systemName: 'jira',
        connectionId: 'conn-456',
      }

      const encrypted = await encryptConnectorSecret(plaintext, associatedData)
      const decrypted = await decryptConnectorSecret(encrypted, associatedData)

      expect(decrypted).toBe(plaintext)
    })

    it('should fail decryption with wrong associated data', async () => {
      const plaintext = 'test-token'
      const correctAd: AssociatedData = {
        organizationId: 'org-123',
        systemName: 'jira',
        connectionId: 'conn-456',
      }
      const wrongAd: AssociatedData = {
        organizationId: 'org-999', // Different org
        systemName: 'jira',
        connectionId: 'conn-456',
      }

      const encrypted = await encryptConnectorSecret(plaintext, correctAd)

      await expect(decryptConnectorSecret(encrypted, wrongAd)).rejects.toThrow(
        /Associated data mismatch/
      )
    })

    it('should produce different ciphertext for same plaintext with different associated data', async () => {
      const plaintext = 'same-token'
      const ad1: AssociatedData = {
        organizationId: 'org-1',
        systemName: 'jira',
        connectionId: 'conn-1',
      }
      const ad2: AssociatedData = {
        organizationId: 'org-2',
        systemName: 'jira',
        connectionId: 'conn-2',
      }

      const encrypted1 = await encryptConnectorSecret(plaintext, ad1)
      const encrypted2 = await encryptConnectorSecret(plaintext, ad2)

      // Ciphertext should be different (nonce is random)
      expect(encrypted1.ciphertext).not.toEqual(encrypted2.ciphertext)
      expect(encrypted1.nonce).not.toEqual(encrypted2.nonce)

      // But both should decrypt to same plaintext with correct AD
      const decrypted1 = await decryptConnectorSecret(encrypted1, ad1)
      const decrypted2 = await decryptConnectorSecret(encrypted2, ad2)

      expect(decrypted1).toBe(plaintext)
      expect(decrypted2).toBe(plaintext)
    })

    it('should fail decryption if tag is tampered', async () => {
      const plaintext = 'test-token'
      const ad: AssociatedData = {
        organizationId: 'org-123',
        systemName: 'jira',
        connectionId: 'conn-456',
      }

      const encrypted = await encryptConnectorSecret(plaintext, ad)
      const tamperedTag = Buffer.from(encrypted.tag)
      tamperedTag[0] ^= 1 // Flip one bit

      await expect(
        decryptConnectorSecret(
          {
            ...encrypted,
            tag: tamperedTag,
          },
          ad
        )
      ).rejects.toThrow()
    })
  })
})
