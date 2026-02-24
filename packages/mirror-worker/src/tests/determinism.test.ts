/**
 * MIRROR WORKER — Replay Determinism Test
 * 
 * Re-run same replay twice => identical local DB state hash
 */

import { SQLiteAdapter } from '../adapters/sqlite-adapter'
import type { OperationalState } from '../types'
import { unlinkSync } from 'fs'

async function testDeterminism(): Promise<void> {
  console.log('[Determinism Test] Starting...')

  // Create test states
  const states: OperationalState[] = [
    {
      subject: { type: 'invoice', fingerprint: 'inv-1' },
      state: 'paid',
      finality: 'irreversible',
      assumed: true,
      reliance: 'must_rely',
      authority_stage: 'native',
      effective_at: '2024-01-01T00:00:00Z',
      proof: { execution_event_id: 'evt-1' },
      canonical: true,
    },
    {
      subject: { type: 'invoice', fingerprint: 'inv-2' },
      state: 'pending',
      finality: 'soft',
      assumed: false,
      reliance: 'advisory',
      authority_stage: 'advisory',
      effective_at: '2024-01-02T00:00:00Z',
      proof: {},
      canonical: false,
    },
    {
      subject: { type: 'subscription', fingerprint: 'sub-1' },
      state: 'cancelled',
      finality: 'firm',
      assumed: false,
      reliance: 'safe_to_rely',
      authority_stage: 'blocking',
      effective_at: '2024-01-03T00:00:00Z',
      proof: { execution_event_id: 'evt-2', settlement_id: 'sett-1' },
      canonical: true,
    },
  ]

  // Test 1: Apply states to first database
  const db1Path = './test-determinism-1.db'
  const adapter1 = new SQLiteAdapter({ dbPath: db1Path })

  for (const state of states) {
    await adapter1.apply(state)
  }

  const hash1 = await adapter1.getStateHash()
  console.log(`[Determinism Test] First run hash: ${hash1}`)
  await adapter1.close()

  // Test 2: Apply same states to second database (in same order)
  const db2Path = './test-determinism-2.db'
  const adapter2 = new SQLiteAdapter({ dbPath: db2Path })

  for (const state of states) {
    await adapter2.apply(state)
  }

  const hash2 = await adapter2.getStateHash()
  console.log(`[Determinism Test] Second run hash: ${hash2}`)
  await adapter2.close()

  // Test 3: Apply states twice to same database (idempotency)
  const db3Path = './test-determinism-3.db'
  const adapter3 = new SQLiteAdapter({ dbPath: db3Path })

  // Apply twice
  for (const state of states) {
    await adapter3.apply(state)
  }
  for (const state of states) {
    await adapter3.apply(state) // Should be idempotent
  }

  const hash3 = await adapter3.getStateHash()
  console.log(`[Determinism Test] Idempotent run hash: ${hash3}`)
  await adapter3.close()

  // Verify determinism
  if (hash1 !== hash2) {
    throw new Error('Determinism test failed: Different hashes for same states')
  }

  if (hash1 !== hash3) {
    throw new Error('Idempotency test failed: Different hash after duplicate application')
  }

  // Cleanup
  try {
    unlinkSync(db1Path)
    unlinkSync(db2Path)
    unlinkSync(db3Path)
  } catch (e) {
    // Ignore cleanup errors
  }

  console.log('[Determinism Test] ✅ PASSED - Replay determinism verified')
}

// Run test
testDeterminism().catch((e) => {
  console.error('[Determinism Test] ❌ FAILED:', e)
  process.exit(1)
})
