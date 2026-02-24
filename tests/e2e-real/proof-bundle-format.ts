/**
 * Proof bundle format and anchor assertions (shared).
 * Validates that proof bundles have required shape and linkable artifacts.
 */

import { expect } from 'vitest'

/** Required shape for a proof bundle (aligned with lib/executeos/proofs/bundles.ts) */
export interface ProofBundleShape {
  id?: string
  runId?: string
  identityId: string
  provider: string
  action: string
  proof: {
    id?: string
    screenshot?: string
    link?: string
    receipt?: unknown
    metadata?: Record<string, unknown>
    timestamp: string
  }
  createdAt?: string
}

/** What-changed summary (optional but recommended) */
export interface WhatChangedSummary {
  provider: string
  action: string
  externalId?: string
  link?: string
  summary?: string
}

export function assertValidProofBundle(bundle: unknown): asserts bundle is ProofBundleShape {
  expect(bundle).toBeDefined()
  expect(typeof bundle).toBe('object')
  const b = bundle as Record<string, unknown>
  expect(typeof b.identityId).toBe('string')
  expect(typeof b.provider).toBe('string')
  expect(typeof b.action).toBe('string')
  expect(b.proof).toBeDefined()
  expect(typeof (b.proof as Record<string, unknown>).timestamp).toBe('string')
}

export function assertProofHasAnchor(bundle: ProofBundleShape): void {
  const proof = bundle.proof
  const hasId = proof.id != null && String(proof.id).length > 0
  const hasLink = proof.link != null && String(proof.link).length > 0
  const hasReceipt = proof.receipt != null
  expect(hasId || hasLink || hasReceipt).toBe(true)
}
