/**
 * COUNTERPARTY ADOPTION LAYER — SDK tests
 * 1) SDK preCheck returns decision + headers parse
 */

import { describe, it, expect, vi } from 'vitest'
import { ExecutionOSCounterpartyClient } from '../../packages/counterparty/src/executionosCounterpartyClient'

describe('Counterparty SDK', () => {
  it('preCheck returns decision and reason_code', async () => {
    const client = new ExecutionOSCounterpartyClient({
      baseUrl: 'https://example.com',
      apiKey: 'test-key',
    })

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        intent_id: 'intent-1',
        decision: 'allow',
        risk_level: 'low',
        confidence: 0.92,
        reason_code: 'HIGH_CONFIDENCE',
      }),
    })

    const result = await client.preCheck({
      externalSystem: 'xero',
      intendedAction: 'pay',
      subjectType: 'invoice',
      subjectFingerprint: 'fp-123',
    })

    expect(result.decision).toBe('allow')
    expect(result.reason_code).toBe('HIGH_CONFIDENCE')
    expect(result.confidence).toBe(0.92)
  })
})
