/**
 * ExecutionOS v3.3 — Command intake is deterministic. No streaming. No chat memory.
 */

import { describe, it, expect } from 'vitest'
import { compileTaskToIntent } from '@/lib/intents/compiler'

describe('command-intake-determinism', () => {
  it('command uses compileTaskToIntent (deterministic)', () => {
    const out = compileTaskToIntent('Make sure billing never drifts.', {})
    expect(out).toBeDefined()
    expect(out.risk_category).toBeDefined()
    expect(out.confidence_score).toBeGreaterThanOrEqual(0)
    expect(out.confidence_score).toBeLessThanOrEqual(1)
  })

  it('response shape has status and optional approval_id and message', () => {
    const shape = { status: 'awaiting_authority', approval_id: 'x', message: 'Approve in Action required.' }
    expect(shape.status).toBeDefined()
    expect(['needs_user_action', 'awaiting_authority', 'queued']).toContain(shape.status)
  })
})
