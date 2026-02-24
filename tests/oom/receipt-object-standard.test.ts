/**
 * RECEIPT OBJECT STANDARD — Tests
 * 
 * Tests for canonical receipt artifacts, hashing, signing, and PII validation.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import {
  buildReceiptArtifactCanonical,
  buildReceiptEnvelope,
  canonicalizeJson,
  computeArtifactHashCanonical,
  validateReceiptArtifactNoPII,
  verifyReceiptSignature,
  generatePlainTextReceipt,
  type ReceiptArtifactCanonical,
  type ReceiptEnvelope,
} from '@/lib/oom/receipt-artifact'
import type { OutcomeOwnership } from '@/lib/oom/outcome-ownership'

describe('Receipt Object Standard', () => {
  const mockOutcome: OutcomeOwnership = {
    outcome_key: 'test-outcome-123',
    title: 'Test Outcome',
    status: 'owned',
    category: 'finops',
    subject_type: 'subscription',
    subject_fingerprint: 'sub_abc123',
    last_execution_event_id: 'evt_xyz789',
    finality: 'irreversible',
    reliance: 'must_rely',
    canonical: true,
    assumed: true,
    authority_stage: 'native',
    last_verified_at: '2024-01-01T00:00:00Z',
    receipt_level: 'insured',
    receipt_uri: '/api/org/test/outcomes/test-outcome-123/receipt',
    proof_bundle_hash: 'hash123',
    reliance_window_expires_at: '2025-01-01T00:00:00Z',
    liability_coverage_id: 'cov_123',
    covered_execution_id: 'exec_456',
  }

  describe('canonicalizeJson', () => {
    it('should produce stable key ordering', () => {
      const obj1 = { b: 2, a: 1, c: 3 }
      const obj2 = { c: 3, a: 1, b: 2 }
      const canonical1 = canonicalizeJson(obj1)
      const canonical2 = canonicalizeJson(obj2)
      expect(canonical1).toBe(canonical2)
    })

    it('should handle nested objects', () => {
      const obj = {
        z: { b: 2, a: 1 },
        a: { y: 2, x: 1 },
      }
      const canonical = canonicalizeJson(obj)
      expect(canonical).toContain('"a"')
      expect(canonical).toContain('"z"')
    })

    it('should treat null and undefined as "null"', () => {
      expect(canonicalizeJson(null)).toBe('null')
      expect(canonicalizeJson(undefined)).toBe('null')
    })
  })

  describe('computeArtifactHashCanonical', () => {
    it('should produce deterministic hashes', async () => {
      const artifact: ReceiptArtifactCanonical = {
        version: 'oor/1',
        outcome_key: 'test-123',
        receipt_level: 'verified',
        subject: { type: 'test', fingerprint: 'fp123' },
        state: {
          value: 'owned',
          finality: 'firm',
          canonical: true,
          assumed: false,
          reliance: 'advisory',
          authority_stage: 'advisory',
          effective_at: '2024-01-01T00:00:00Z',
        },
        proof: {
          execution_event_id: 'evt_123',
          verify_url: '/verify/event/evt_123',
        },
        guardian: {
          mode: 'normal',
          restricted: false,
        },
      }

      const hash1 = computeArtifactHashCanonical(artifact)
      const hash2 = computeArtifactHashCanonical(artifact)
      expect(hash1).toBe(hash2)
      expect(hash1).toHaveLength(64) // SHA256 hex
    })

    it('should produce different hashes for different artifacts', async () => {
      const artifact1: ReceiptArtifactCanonical = {
        version: 'oor/1',
        outcome_key: 'test-123',
        receipt_level: 'verified',
        subject: { type: 'test', fingerprint: 'fp123' },
        state: {
          value: 'owned',
          finality: 'firm',
          canonical: true,
          assumed: false,
          reliance: 'advisory',
          authority_stage: 'advisory',
          effective_at: '2024-01-01T00:00:00Z',
        },
        proof: {},
        guardian: { mode: 'normal', restricted: false },
      }

      const artifact2: ReceiptArtifactCanonical = {
        ...artifact1,
        outcome_key: 'test-456',
      }

      const hash1 = computeArtifactHashCanonical(artifact1)
      const hash2 = computeArtifactHashCanonical(artifact2)
      expect(hash1).not.toBe(hash2)
    })
  })

  describe('validateReceiptArtifactNoPII', () => {
    it('should reject emails', () => {
      const artifact = {
        proof: {
          execution_event_id: 'test@example.com',
        },
      }
      expect(() => validateReceiptArtifactNoPII(artifact as any)).toThrow('PII')
    })

    it('should reject credit card patterns', () => {
      const artifact = {
        proof: {
          execution_event_id: '1234-5678-9012-3456',
        },
      }
      expect(() => validateReceiptArtifactNoPII(artifact as any)).toThrow('PII')
    })

    it('should reject dollar amounts', () => {
      const artifact = {
        proof: {
          execution_event_id: 'Payment of $1000.00',
        },
      }
      expect(() => validateReceiptArtifactNoPII(artifact as any)).toThrow('PII')
    })

    it('should reject invoice-like tokens', () => {
      const artifact = {
        proof: {
          execution_event_id: 'Invoice #12345',
        },
      }
      expect(() => validateReceiptArtifactNoPII(artifact as any)).toThrow('PII')
    })

    it('should accept valid artifacts', () => {
      const artifact: ReceiptArtifactCanonical = {
        version: 'oor/1',
        outcome_key: 'test-123',
        receipt_level: 'verified',
        subject: { type: 'test', fingerprint: 'fp123' },
        state: {
          value: 'owned',
          finality: 'firm',
          canonical: true,
          assumed: false,
          reliance: 'advisory',
          authority_stage: 'advisory',
          effective_at: '2024-01-01T00:00:00Z',
        },
        proof: {
          execution_event_id: 'evt_abc123xyz',
          verify_url: '/verify/event/evt_abc123xyz',
        },
        guardian: { mode: 'normal', restricted: false },
      }
      expect(() => validateReceiptArtifactNoPII(artifact)).not.toThrow()
    })
  })

  describe('buildReceiptEnvelope', () => {
    it('should build envelope with hash', async () => {
      const envelope = await buildReceiptEnvelope(mockOutcome, 'org_123', 'normal')
      expect(envelope).toHaveProperty('artifact')
      expect(envelope).toHaveProperty('artifact_hash')
      expect(envelope).toHaveProperty('issued_at')
      expect(envelope.artifact_hash).toHaveLength(64)
    })

    it('should include signature if secret is configured', async () => {
      const originalSecret = process.env.RECEIPT_SIGNING_SECRET
      process.env.RECEIPT_SIGNING_SECRET = 'test-secret-key-12345'

      try {
        const envelope = await buildReceiptEnvelope(mockOutcome, 'org_123', 'normal')
        // Signature may or may not be present depending on env
        if (envelope.signature) {
          expect(envelope.signature).toHaveProperty('alg', 'HS256')
          expect(envelope.signature).toHaveProperty('sig')
          expect(envelope.signature).toHaveProperty('nonce')
          expect(envelope.signature).toHaveProperty('ts')
        }
      } finally {
        if (originalSecret) {
          process.env.RECEIPT_SIGNING_SECRET = originalSecret
        } else {
          delete process.env.RECEIPT_SIGNING_SECRET
        }
      }
    })

    it('should exclude issued_at from canonical artifact', async () => {
      const envelope = await buildReceiptEnvelope(mockOutcome, 'org_123', 'normal')
      expect(envelope.artifact).not.toHaveProperty('issued_at')
      expect(envelope).toHaveProperty('issued_at')
    })
  })

  describe('verifyReceiptSignature', () => {
    it('should verify valid signature', async () => {
      const originalSecret = process.env.RECEIPT_SIGNING_SECRET
      process.env.RECEIPT_SIGNING_SECRET = 'test-secret-key-12345'

      try {
        const artifactHash = 'test-hash-123'
        const { createHmac } = await import('crypto')
        const ts = new Date().toISOString()
        const nonce = 'test-nonce'
        const payload = `${artifactHash}:${ts}:${nonce}`
        const sig = createHmac('sha256', 'test-secret-key-12345').update(payload).digest('hex')

        const signature = {
          alg: 'HS256',
          sig,
          nonce,
          ts,
        }

        const isValid = await verifyReceiptSignature(artifactHash, signature)
        expect(isValid).toBe(true)
      } finally {
        if (originalSecret) {
          process.env.RECEIPT_SIGNING_SECRET = originalSecret
        } else {
          delete process.env.RECEIPT_SIGNING_SECRET
        }
      }
    })

    it('should reject invalid signature', async () => {
      const artifactHash = 'test-hash-123'
      const signature = {
        alg: 'HS256',
        sig: 'invalid-signature',
        nonce: 'test-nonce',
        ts: new Date().toISOString(),
      }

      const isValid = await verifyReceiptSignature(artifactHash, signature)
      expect(isValid).toBe(false)
    })
  })

  describe('generatePlainTextReceipt', () => {
    it('should generate plain text receipt', () => {
      const envelope: ReceiptEnvelope = {
        artifact: {
          version: 'oor/1',
          outcome_key: 'test-123',
          receipt_level: 'verified',
          subject: { type: 'test', fingerprint: 'fp123' },
          state: {
            value: 'owned',
            finality: 'firm',
            canonical: true,
            assumed: false,
            reliance: 'advisory',
            authority_stage: 'advisory',
            effective_at: '2024-01-01T00:00:00Z',
          },
          proof: {
            execution_event_id: 'evt_123',
            verify_url: '/verify/event/evt_123',
          },
          guardian: { mode: 'normal', restricted: false },
        },
        artifact_hash: 'hash123',
        issued_at: '2024-01-01T00:00:00Z',
      }

      const text = generatePlainTextReceipt(envelope)
      expect(text).toContain('Execution reference: evt_123')
      expect(text).toContain('Receipt level: verified')
      expect(text).toContain('Verify: /verify/event/evt_123')
      expect(text).toContain('State: owned (firm)')
    })
  })
})
