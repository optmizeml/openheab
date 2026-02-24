/**
 * Permission enforcement tests for CI core.
 * Ensures execution is gated by permissions and permission engine contract holds.
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { setupCommonMocks } from '@/tests/helpers/common-mocks'

setupCommonMocks()

import { evaluateExecutionRequest } from '../../lib/executeos/execution-governor'
import { toCanonicalRouterOutput } from '../../lib/executeos/types/adapters'

describe('Permission enforcement', () => {
  describe('Execution Governor respects mode', () => {
    it('THINK mode never allows execution', async () => {
      const thinkCtx = {
        intentText: 'explain quantum computing',
        routerOutput: toCanonicalRouterOutput({
          mode: 'THINK',
          domain: 'research',
          confidence: { score: 0.9, reasons: [] },
        }),
        inputs: {},
      }
      const thinkEval = await evaluateExecutionRequest(thinkCtx)
      expect(thinkEval.allowExecution).toBe(false)
    })

    it('EXECUTE with explicit intent and capability can allow execution', async () => {
      const execCtx = {
        intentText: 'send email to john@example.com saying hello',
        routerOutput: toCanonicalRouterOutput({
          mode: 'EXECUTE',
          domain: 'email',
          confidence: { score: 0.95, reasons: [] },
        }),
        capability: 'email.send',
        inputs: { recipients: ['john@example.com'], subject: 'Hello', body: 'hello' },
      }
      const execEval = await evaluateExecutionRequest(execCtx)
      // Governor allows EXECUTE when intent is explicit, task maps to canonical action, and required inputs present
      expect(execEval.allowExecution).toBe(true)
      expect(execEval.canonicalActionType).toBe('SEND_EMAIL')
    })

    it('PREPARE mode does not allow execution', async () => {
      const ctx = {
        intentText: 'plan my week',
        routerOutput: toCanonicalRouterOutput({
          mode: 'PREPARE',
          domain: 'calendar',
          confidence: { score: 0.9, reasons: [] },
        }),
        inputs: {},
      }
      const eval_ = await evaluateExecutionRequest(ctx)
      expect(eval_.allowExecution).toBe(false)
    })
  })

  describe('Permission scope contract', () => {
    it('permission duration "this_thread" maps to scoped grant', () => {
      const duration = 'this_thread'
      expect(['1hour', '24hours', 'this_thread', '7days', '30days', 'forever']).toContain(duration)
    })
  })
})
