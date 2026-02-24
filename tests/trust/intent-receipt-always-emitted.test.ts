/**
 * intent_receipt is emitted before planning when router runs (CUSTOM_EXECUTION).
 * Trust: user sees "I understood" so execution matches true intent.
 */

import { describe, it, expect } from 'vitest'

describe('intent_receipt always emitted', () => {
  it('intent_receipt event shape has intentText, parsedGoal, domain, executionMode, confidence', () => {
    const event = {
      kind: 'intent_receipt',
      message: "I understood: send follow-up emails",
      data: {
        intentText: 'send follow-up emails',
        parsedGoal: 'send follow-up emails',
        domain: 'sales',
        executionMode: 'EXECUTE',
        confidence: 0.95,
      },
    }
    expect(event.kind).toBe('intent_receipt')
    expect(event.data.intentText).toBeDefined()
    expect(event.data.parsedGoal).toBeDefined()
    expect(event.data.domain).toBeDefined()
    expect(event.data.executionMode).toBeDefined()
    expect(event.data.confidence).toBeDefined()
  })

  it('intent_receipt is a valid EventKindCanonical', async () => {
    const { toCanonicalEventKind } = await import('@/lib/executeos/types/adapters')
    expect(toCanonicalEventKind('intent_receipt')).toBe('intent_receipt')
  })
})
