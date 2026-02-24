/**
 * Task Type Gate — Integration (conversation handler).
 * Heavy: loads full conversation-handler. Run in CI only, not in local gate.
 */
import { describe, it, expect } from 'vitest'

describe('Task Type Gate - Integration (conversation handler)', () => {
  it('should verify gate is called before execution in conversation handler', async () => {
    const { runConversationTurn } = await import('@/lib/executeos/conversation-handler')

    const result = await runConversationTurn({
      message: 'write me a sales script',
      executionEnabled: true,
      userId: 'test-user',
      runId: 'test-run',
    })

    expect(result.mode).toBe('THINK')
    expect(result.mode).not.toBe('EXECUTE')
    expect(result.response?.content).toBeDefined()
  })
})
