/**
 * V6 — Replay Token Single-Use Tests
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { isExecutionTokenUsed, markExecutionTokenUsed } from '@/lib/execution/v6-replay-safety'
import { createServiceClient } from '@/lib/supabase/service'

describe('V6 Replay Token Single-Use', () => {
  const testToken = 'test-execution-token-123'

  beforeEach(async () => {
    const service = createServiceClient()
    await service
      .from('execution_tokens_used')
      .delete()
      .eq('execution_token', testToken)
      .catch(() => {})
  })

  it('should mark execution_token as used', async () => {
    const usedBefore = await isExecutionTokenUsed(testToken)
    expect(usedBefore).toBe(false)

    await markExecutionTokenUsed(testToken, 'test-event-id')

    const usedAfter = await isExecutionTokenUsed(testToken)
    expect(usedAfter).toBe(true)
  })

  it('should prevent replay with same token', async () => {
    await markExecutionTokenUsed(testToken, 'event-1')

    // Attempting to use same token again should be detected
    const isUsed = await isExecutionTokenUsed(testToken)
    expect(isUsed).toBe(true)
  })
})
