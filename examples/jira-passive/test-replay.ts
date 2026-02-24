/**
 * JIRA PASSIVE INTEGRATION — Replay Test
 * 
 * Tests that replaying the same states twice produces identical results.
 */

import { JiraAdapter } from './adapter'

// OperationalState type
interface OperationalState {
  subject: { type: string; fingerprint: string }
  state: string
  finality: 'soft' | 'firm' | 'irreversible'
  assumed: boolean
  reliance: 'advisory' | 'safe_to_rely' | 'must_rely'
  authority_stage: 'advisory' | 'blocking' | 'native'
  effective_at: string
  proof: {
    execution_event_id?: string
    settlement_id?: string
    hash_proof?: string
    chain_proof?: Record<string, unknown>
  }
  canonical: boolean
}

async function testReplay(): Promise<void> {
  console.log('[Jira Replay Test] Starting...')

  const adapter1 = new JiraAdapter()
  const adapter2 = new JiraAdapter()

  // Simulate replaying same states
  const testStates = [
    {
      subject: { type: 'ticket', fingerprint: 'JIRA-123' },
      state: 'closed',
      finality: 'irreversible' as const,
      assumed: true,
      reliance: 'must_rely' as const,
      authority_stage: 'native' as const,
      effective_at: '2024-01-01T00:00:00Z',
      proof: { execution_event_id: 'evt-1' },
      canonical: true,
    },
  ]

  // Apply to first adapter
  for (const state of testStates) {
    await adapter1.apply(state)
  }

  const hash1 = await adapter1.getStateHash()

  // Apply to second adapter (same states)
  for (const state of testStates) {
    await adapter2.apply(state)
  }

  const hash2 = await adapter2.getStateHash()

  // Verify determinism
  if (hash1 !== hash2) {
    throw new Error('Replay determinism test failed')
  }

  // Test idempotency: apply same state twice
  await adapter1.apply(testStates[0])
  const hash3 = await adapter1.getStateHash()

  if (hash1 !== hash3) {
    throw new Error('Idempotency test failed')
  }

  await adapter1.close()
  await adapter2.close()

  console.log('[Jira Replay Test] ✅ PASSED')
}

testReplay().catch((e) => {
  console.error('[Jira Replay Test] ❌ FAILED:', e)
  process.exit(1)
})
