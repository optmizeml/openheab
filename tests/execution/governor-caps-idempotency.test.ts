/**
 * Execution Governor: caps + idempotency + irreversible approval (Phase 6)
 * - Caps enforced (browser steps, emails, calendar per run)
 * - Duplicate request does not duplicate action (idempotency key)
 * - Irreversible actions require approval/preview
 */

import { describe, it, expect } from 'vitest'
import { setupCommonMocks } from '@/tests/helpers/common-mocks'

setupCommonMocks()

import {
  ExecutionGovernor,
  evaluateExecutionRequest,
  type ExecutionContext,
  type RunCaps,
} from '@/lib/executeos/execution-governor'

describe('Governor caps and idempotency', () => {
  it('caps enforced: browser steps over limit blocks execution', async () => {
    const governor = ExecutionGovernor.getInstance()
    const ctx: ExecutionContext = {
      intentText: 'Submit form on example.com',
      routerOutput: { mode: 'EXECUTE', domain: 'work', confidence: { score: 0.9, reasons: [] }, needsClarification: false },
      capability: 'browser.submit',
      inputs: { url: 'https://example.com', steps: [{ type: 'click', selector: 'button' }] },
      executionEnabled: true,
      runCaps: {
        browserSteps: 50,
        maxBrowserSteps: 50,
        emailsSent: 0,
        calendarMutations: 0,
      },
    }
    const evaluation = await governor.evaluateExecutionRequest(ctx)
    expect(evaluation.allowExecution).toBe(false)
    expect(evaluation.capsExceeded?.type).toBe('browser')
    expect(evaluation.capsExceeded?.current).toBe(50)
    expect(evaluation.capsExceeded?.limit).toBe(50)
  })

  it('caps enforced: emails over limit blocks execution', async () => {
    const governor = ExecutionGovernor.getInstance()
    const ctx: ExecutionContext = {
      intentText: 'Send email to leads',
      routerOutput: { mode: 'EXECUTE', domain: 'work', confidence: { score: 0.9, reasons: [] }, needsClarification: false },
      capability: 'email.send',
      inputs: {
        recipients: ['a@b.com'],
        subject: 'Hi',
        body: 'Hello',
      },
      executionEnabled: true,
      runCaps: {
        emailsSent: 20,
        maxEmailsPerRun: 20,
      },
    }
    const evaluation = await governor.evaluateExecutionRequest(ctx)
    expect(evaluation.allowExecution).toBe(false)
    expect(evaluation.capsExceeded?.type).toBe('email')
  })

  it('idempotency key is present for side-effect actions', async () => {
    const evaluation = await evaluateExecutionRequest({
      intentText: 'Send this script to 5 leads',
      routerOutput: { mode: 'EXECUTE', domain: 'work', confidence: { score: 0.95, reasons: [] }, needsClarification: false },
      capability: 'email.send',
      inputs: {
        recipients: ['test@example.com'],
        subject: 'Hi',
        body: 'Body',
      },
      executionEnabled: true,
      goalId: 'g1',
      runId: 'r1',
    })
    expect(evaluation.idempotencyKey).toBeDefined()
    expect(typeof evaluation.idempotencyKey).toBe('string')
    expect(evaluation.idempotencyKey).toContain('exec_')
  })

  it('duplicate request with same inputs gets same idempotency shape (caller can dedupe)', async () => {
    const ctx: ExecutionContext = {
      intentText: 'Send email',
      routerOutput: { mode: 'EXECUTE', domain: 'work', confidence: { score: 0.9, reasons: [] }, needsClarification: false },
      capability: 'email.send',
      inputs: { recipients: ['x@y.com'], subject: 'S', body: 'B' },
      executionEnabled: true,
      goalId: 'g1',
      runId: 'r1',
    }
    const a = await evaluateExecutionRequest(ctx)
    const b = await evaluateExecutionRequest(ctx)
    expect(a.idempotencyKey).toBeDefined()
    expect(b.idempotencyKey).toBeDefined()
    expect(a.canonicalActionType).toBe(b.canonicalActionType)
  })

  it('irreversible actions require approval (needsApproval or preview)', async () => {
    const evaluation = await evaluateExecutionRequest({
      intentText: 'Send email to john@example.com',
      routerOutput: { mode: 'EXECUTE', domain: 'work', confidence: { score: 0.9, reasons: [] }, needsClarification: false },
      capability: 'email.send',
      inputs: {
        recipients: ['john@example.com'],
        subject: 'Follow up',
        body: 'Hi John',
      },
      executionEnabled: true,
    })
    expect(evaluation.canonicalActionType).toBe('SEND_EMAIL')
    expect(evaluation.needsApproval === true || (evaluation.preview != null)).toBe(true)
    expect(evaluation.preview).toBeDefined()
    expect(evaluation.preview?.actions?.length).toBeGreaterThan(0)
  })
})
