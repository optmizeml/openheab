/**
 * Proof bundle format tests — run in any env.
 * Shared types/assertions live in proof-bundle-format.ts.
 */

import { describe, it, expect } from 'vitest'
import {
  assertValidProofBundle,
  assertProofHasAnchor,
  type ProofBundleShape,
} from './proof-bundle-format'

describe('Proof bundle format', () => {
  it('validates required fields', () => {
    const valid = {
      identityId: 'id-1',
      provider: 'gmail',
      action: 'send',
      proof: { timestamp: new Date().toISOString(), id: 'msg-123' },
    }
    assertValidProofBundle(valid)
  })

  it('rejects missing proof.timestamp', () => {
    const invalid = {
      identityId: 'id-1',
      provider: 'gmail',
      action: 'send',
      proof: {},
    }
    expect(() => assertValidProofBundle(invalid)).toThrow()
  })

  it('requires at least one anchor (id, link, or receipt)', () => {
    const withId = {
      identityId: 'id-1',
      provider: 'gmail',
      action: 'send',
      proof: { timestamp: new Date().toISOString(), id: 'msg-456' },
    }
    assertProofHasAnchor(withId as ProofBundleShape)

    const withLink = {
      identityId: 'id-1',
      provider: 'calendar',
      action: 'create_event',
      proof: { timestamp: new Date().toISOString(), link: 'https://calendar.google.com/event/1' },
    }
    assertProofHasAnchor(withLink as ProofBundleShape)
  })
})
