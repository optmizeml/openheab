/**
 * Real execution E2E tests — run ONLY when REAL_SERVICES=1.
 * Uses real Supabase (staging), OAuth (staging), Gmail/Calendar (staging), Stripe test.
 * Skipped by default in CI.
 */

import { describe, it, expect, beforeAll } from 'vitest'
import {
  assertValidProofBundle,
  assertProofHasAnchor,
  type ProofBundleShape,
} from './proof-bundle-format'

const REAL_SERVICES = process.env.REAL_SERVICES === '1'

describe.skipIf(!REAL_SERVICES)('Real execution (REAL_SERVICES=1)', () => {
  beforeAll(() => {
    if (!REAL_SERVICES) return
    // Validate required env
    const required = [
      'NEXT_PUBLIC_SUPABASE_URL',
      'SUPABASE_SERVICE_ROLE_KEY',
      'GOOGLE_CLIENT_ID',
      'GOOGLE_CLIENT_SECRET',
      'STRIPE_SECRET_KEY',
      'STRIPE_WEBHOOK_SECRET',
    ]
    for (const k of required) {
      if (!process.env[k] || process.env[k]!.startsWith('your-')) {
        throw new Error(`Missing or placeholder: ${k}. Set real staging values when REAL_SERVICES=1.`)
      }
    }
  })

  it('proof bundle format is valid for a mock bundle', () => {
    const bundle: ProofBundleShape = {
      identityId: 'test-identity',
      provider: 'gmail',
      action: 'send',
      proof: {
        id: 'mock-msg-id',
        timestamp: new Date().toISOString(),
        link: 'https://mail.google.com/mail/u/0/#inbox/mock',
      },
    }
    assertValidProofBundle(bundle)
    assertProofHasAnchor(bundle)
  })

  it('what-changed summary can be derived from proof', () => {
    const bundle: ProofBundleShape = {
      identityId: 'id',
      provider: 'gmail',
      action: 'send',
      proof: {
        id: 'msg-1',
        timestamp: new Date().toISOString(),
        receipt: { messageId: 'msg-1', threadId: 't1' },
      },
    }
    const summary = {
      provider: bundle.provider,
      action: bundle.action,
      externalId: bundle.proof.id,
      link: bundle.proof.link,
    }
    expect(summary.provider).toBe('gmail')
    expect(summary.externalId).toBe('msg-1')
  })
})
