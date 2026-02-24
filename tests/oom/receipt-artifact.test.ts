/**
 * RECEIPT ARTIFACT — Tests
 * 
 * Ensures receipt artifacts are built correctly, privacy-safe, and deterministic.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  buildReceiptArtifact,
  validateReceiptArtifactNoPII,
  canonicalizeJson,
  computeArtifactHash,
} from '@/lib/oom/receipt-artifact'
import {
  signReceipt,
  verifyReceiptSig,
  buildReceiptPayload,
} from '@/lib/oom/receipt-signing'
import type { OutcomeOwnership } from '@/lib/oom/outcome-ownership'

// Mock resolveProofBundleHash
vi.mock('@/lib/oom/receipts', () => ({
  resolveProofBundleHash: vi.fn().mockResolvedValue('mock-hash-123'),
}))

describe('Receipt Artifact', () => {
  const mockOrganizationId = 'org-123'
  const mockOutcome: OutcomeOwnership = {
    outcome_key: 'guarantee:test-1',
    title: 'Test Guarantee',
    category: 'finops',
    status: 'owned',
    subject_type: 'guarantee',
    subject_fingerprint: 'test-1',
    last_execution_event_id: 'evt-123',
    finality: 'irreversible',
    reliance: 'must_rely',
    assumed: true,
    canonical: true,
    reliance_window_expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    receipt_level: 'must_rely',
    receipt_uri: '/api/org/org-123/outcomes/guarantee:test-1/receipt',
  }

  describe('buildReceiptArtifact', () => {
    it('returns required fields for outcome with execution_event_id', async () => {
      const artifact = await buildReceiptArtifact(mockOutcome, mockOrganizationId)

      expect(artifact.version).toBe('oor-receipt-v1')
      expect(artifact.outcome_key).toBe('guarantee:test-1')
      expect(artifact.organization_id).toBe(mockOrganizationId)
      expect(artifact.subject.type).toBe('guarantee')
      expect(artifact.subject.fingerprint).toBe('test-1')
      expect(artifact.receipt_level).toBe('must_rely')
      expect(artifact.canonical).toBe(true)
      expect(artifact.finality).toBe('irreversible')
      expect(artifact.assumed).toBe(true)
      expect(artifact.reliance_level).toBe('must_rely')
      expect(artifact.execution_reference).not.toBeNull()
      expect(artifact.execution_reference?.execution_event_id).toBe('evt-123')
      expect(artifact.links.verify_event_url).toBe('/api/verify/event/evt-123')
      expect(artifact.links.receipt_uri).toBe('/api/org/org-123/outcomes/guarantee:test-1/receipt')
    })

    it('handles outcome without execution_event_id', async () => {
      const outcomeWithoutEvent: OutcomeOwnership = {
        ...mockOutcome,
        last_execution_event_id: undefined,
        receipt_level: 'none',
      }

      const artifact = await buildReceiptArtifact(outcomeWithoutEvent, mockOrganizationId)

      expect(artifact.receipt_level).toBe('none')
      expect(artifact.execution_reference).toBeNull()
      expect(artifact.links.verify_event_url).toBe('')
    })

    it('sets expires_at for must_rely/insured', async () => {
      const artifact = await buildReceiptArtifact(mockOutcome, mockOrganizationId)
      expect(artifact.expires_at).toBe(mockOutcome.reliance_window_expires_at)
    })

    it('sets expires_at to null for verified', async () => {
      const verifiedOutcome: OutcomeOwnership = {
        ...mockOutcome,
        receipt_level: 'verified',
        reliance_window_expires_at: undefined,
      }

      const artifact = await buildReceiptArtifact(verifiedOutcome, mockOrganizationId)
      expect(artifact.expires_at).toBeNull()
    })
  })

  describe('canonicalizeJson', () => {
    it('produces stable ordering (same object -> same string)', () => {
      const obj1 = { b: 2, a: 1, c: { z: 3, y: 2, x: 1 } }
      const obj2 = { a: 1, b: 2, c: { x: 1, y: 2, z: 3 } }

      const json1 = canonicalizeJson(obj1)
      const json2 = canonicalizeJson(obj2)

      expect(json1).toBe(json2)
    })

    it('handles arrays', () => {
      const obj = { items: [3, 1, 2] }
      const json = canonicalizeJson(obj)
      expect(json).toContain('"items":[3,1,2]')
    })

    it('handles null and undefined', () => {
      expect(canonicalizeJson(null)).toBe('null')
      expect(canonicalizeJson(undefined)).toBe('null') // undefined treated as null
    })
  })

  describe('computeArtifactHash', () => {
    it('produces deterministic hash', async () => {
      const artifact1 = await buildReceiptArtifact(mockOutcome, mockOrganizationId)
      const artifact2 = await buildReceiptArtifact(mockOutcome, mockOrganizationId)

      const hash1 = computeArtifactHash(artifact1)
      const hash2 = computeArtifactHash(artifact2)

      expect(hash1).toBe(hash2)
      expect(hash1).toMatch(/^[a-f0-9]{64}$/) // SHA256 hex
    })
  })

  describe('validateReceiptArtifactNoPII', () => {
    it('passes for clean artifact', async () => {
      const artifact = await buildReceiptArtifact(mockOutcome, mockOrganizationId)
      expect(() => validateReceiptArtifactNoPII(artifact)).not.toThrow()
    })

    it('fails if email detected', async () => {
      const artifact = await buildReceiptArtifact(mockOutcome, mockOrganizationId)
      // Inject email into subject fingerprint
      artifact.subject.fingerprint = 'test@example.com'

      expect(() => validateReceiptArtifactNoPII(artifact)).toThrow('PII detected')
    })

    it('fails if credit card pattern detected', async () => {
      const artifact = await buildReceiptArtifact(mockOutcome, mockOrganizationId)
      artifact.subject.fingerprint = '1234-5678-9012-3456'

      expect(() => validateReceiptArtifactNoPII(artifact)).toThrow('PII detected')
    })

    it('fails if invoice pattern detected', async () => {
      const artifact = await buildReceiptArtifact(mockOutcome, mockOrganizationId)
      artifact.subject.fingerprint = 'invoice #12345'

      expect(() => validateReceiptArtifactNoPII(artifact)).toThrow('PII detected')
    })

    it('fails if long digit sequence detected', async () => {
      const artifact = await buildReceiptArtifact(mockOutcome, mockOrganizationId)
      artifact.subject.fingerprint = '12345678901234'

      expect(() => validateReceiptArtifactNoPII(artifact)).toThrow('PII detected')
    })
  })

  describe('Receipt Signing', () => {
    beforeEach(() => {
      // Clear env vars
      delete process.env.RECEIPT_SIGNING_SECRET
      delete process.env.EXECUTIONOS_LEDGER_SIGNING_SECRET
    })

    it('signs receipt when secret is set', () => {
      process.env.RECEIPT_SIGNING_SECRET = 'test-secret-123'
      const canonicalJson = canonicalizeJson({ test: 'data' })
      const sig = signReceipt(canonicalJson)

      expect(sig).not.toBeNull()
      expect(sig?.alg).toBe('HS256')
      expect(sig?.ts).toBeTruthy()
      expect(sig?.nonce).toBeTruthy()
      expect(sig?.signature).toBeTruthy()
    })

    it('returns null when secret is missing', () => {
      const canonicalJson = canonicalizeJson({ test: 'data' })
      const sig = signReceipt(canonicalJson)

      expect(sig).toBeNull()
    })

    it('verifies signature correctly', () => {
      process.env.RECEIPT_SIGNING_SECRET = 'test-secret-123'
      const canonicalJson = canonicalizeJson({ test: 'data' })
      const sig = signReceipt(canonicalJson)

      expect(sig).not.toBeNull()
      const isValid = verifyReceiptSig(canonicalJson, sig!)
      expect(isValid).toBe(true)
    })

    it('rejects invalid signature', () => {
      process.env.RECEIPT_SIGNING_SECRET = 'test-secret-123'
      const canonicalJson = canonicalizeJson({ test: 'data' })
      const sig = signReceipt(canonicalJson)

      expect(sig).not.toBeNull()
      // Modify signature
      const invalidSig = { ...sig!, signature: 'invalid' }
      const isValid = verifyReceiptSig(canonicalJson, invalidSig)
      expect(isValid).toBe(false)
    })

    it('builds receipt payload with signature', () => {
      process.env.RECEIPT_SIGNING_SECRET = 'test-secret-123'
      const artifact = { version: 'v1', test: 'data' }
      const hash = 'abc123'
      const canonicalJson = canonicalizeJson(artifact)

      const payload = buildReceiptPayload(artifact, hash, canonicalJson)

      expect(payload.artifact).toEqual(artifact)
      expect(payload.artifact_hash).toBe(hash)
      expect(payload.sig).not.toBeNull()
    })

    it('builds receipt payload without signature when secret missing', () => {
      const artifact = { version: 'v1', test: 'data' }
      const hash = 'abc123'
      const canonicalJson = canonicalizeJson(artifact)

      const payload = buildReceiptPayload(artifact, hash, canonicalJson)

      expect(payload.artifact).toEqual(artifact)
      expect(payload.artifact_hash).toBe(hash)
      expect(payload.sig).toBeNull()
    })
  })
})
