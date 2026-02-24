/**
 * Payload size — Clearing response under threshold for typical events.
 */

import { describe, it, expect } from 'vitest'

const TARGET_BYTES = 10 * 1024 // 10kb

describe('payload-size', () => {
  it('typical clearing response shape is under target', () => {
    const typical = {
      canonical: true,
      causal_chain: { upstream: [], downstream: [] },
      reliance_level: 'verify',
      policy: 'proceed',
      drift_status: 'aligned',
      policy_hash: 'a'.repeat(64),
      causal_hash: 'b'.repeat(64),
      clearing_reference_url: 'https://example.com/api/public/clearing/ev_1',
    }
    const size = new Blob([JSON.stringify(typical)]).size
    expect(size).toBeLessThan(TARGET_BYTES)
  })

  it('truncated causal chain (5 links) stays small', () => {
    const withChain = {
      canonical: true,
      causal_chain: {
        upstream: Array.from({ length: 5 }, (_, i) => ({ id: `u${i}`, event_type: 'e' })),
        downstream: [],
      },
      reliance_level: 'verify',
      policy: 'proceed',
      drift_status: 'aligned',
      policy_hash: '',
      causal_hash: '',
    }
    const size = new Blob([JSON.stringify(withChain)]).size
    expect(size).toBeLessThan(TARGET_BYTES)
  })
})
