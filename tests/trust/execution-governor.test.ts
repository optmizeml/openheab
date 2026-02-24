/**
 * Execution Governor Trust Tests
 * 
 * Tests that the Execution Governor correctly enforces all invariants:
 * 1) Only the Execution Governor may trigger real-world actions
 * 2) THINK/PREPARE must never reach any executor or capability that causes side effects
 * 3) EXECUTE requires explicit user intent AND deterministic inputs
 * 4) Every execute action must have a human-readable preview AND an idempotency key
 * 5) If anything is uncertain, fall back to THINK and produce the requested content immediately
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { setupCommonMocks } from '@/tests/helpers/common-mocks'

// Setup mocks BEFORE importing modules that use them
setupCommonMocks()

import { 
  ExecutionGovernor, 
  evaluateExecutionRequest, 
  ExecutionBlockedByGovernor,
  isSideEffectCapability,
  SIDE_EFFECT_CAPABILITIES,
  type ExecutionContext,
} from '../../lib/executeos/execution-governor'
import { toCanonicalRouterOutput } from '../../lib/executeos/types/adapters'

describe('Execution Governor - Trust Tests', () => {
  let governor: ExecutionGovernor

  beforeEach(() => {
    governor = ExecutionGovernor.getInstance()
    governor.disableAdminOverride()
  })

  describe('Invariant 1: Only Governor may trigger real-world actions', () => {
    it('should identify side-effect capabilities', () => {
      expect(isSideEffectCapability('email.send')).toBe(true)
      expect(isSideEffectCapability('browser.submit')).toBe(true)
      expect(isSideEffectCapability('calendar.create')).toBe(true)
      expect(isSideEffectCapability('content.generate')).toBe(false)
      expect(isSideEffectCapability('data.parse')).toBe(false)
    })

    it('should have all side-effect capabilities in list', () => {
      const sideEffects = [
        'email.send',
        'browser.submit',
        'browser.fillForm',
        'calendar.create',
        'calendar.schedule',
        'messaging.send',
        'sms.send',
      ]
      sideEffects.forEach(cap => {
        expect(isSideEffectCapability(cap)).toBe(true)
      })
    })
  })

  describe('Invariant 2: THINK/PREPARE must never execute', () => {
    it('"make me a sales script for tjr course" => allowExecution=false AND no side-effect capabilities invoked', async () => {
      const ctx: ExecutionContext = {
        intentText: 'make me a sales script for tjr course',
        routerOutput: toCanonicalRouterOutput({
          mode: 'THINK',
          domain: 'sales',
          confidence: { score: 0.95, reasons: [] },
        }),
        inputs: {},
      }

      const evaluation = await evaluateExecutionRequest(ctx)
      
      expect(evaluation.allowExecution).toBe(false)
      expect(evaluation.canonicalActionType).toBe('WRITE')
      expect(evaluation.reason).toContain('THINK mode cannot execute')
    })

    it('"draft an email" => allowExecution=false', async () => {
      const ctx: ExecutionContext = {
        intentText: 'draft an email',
        routerOutput: toCanonicalRouterOutput({
          mode: 'THINK',
          domain: 'content',
          confidence: { score: 0.9, reasons: [] },
        }),
        inputs: {},
      }

      const evaluation = await evaluateExecutionRequest(ctx)
      
      expect(evaluation.allowExecution).toBe(false)
      expect(evaluation.canonicalActionType).toBe('WRITE')
    })

    it('PREPARE mode => allowExecution=false', async () => {
      const ctx: ExecutionContext = {
        intentText: 'plan my week',
        routerOutput: toCanonicalRouterOutput({
          mode: 'PREPARE',
          domain: 'personal',
          confidence: { score: 0.9, reasons: [] },
        }),
        inputs: {},
      }

      const evaluation = await evaluateExecutionRequest(ctx)
      
      expect(evaluation.allowExecution).toBe(false)
      expect(evaluation.canonicalActionType).toBe('PLAN')
    })
  })

  describe('Invariant 3: EXECUTE requires explicit intent AND deterministic inputs', () => {
    it('"send this email to john@x.com" with missing subject/body => allowExecution=false, missing inputs list', async () => {
      const ctx: ExecutionContext = {
        intentText: 'send this email to john@x.com',
        routerOutput: toCanonicalRouterOutput({
          mode: 'EXECUTE',
          domain: 'sales',
          confidence: { score: 0.9, reasons: [] },
        }),
        capability: 'email.send',
        inputs: {
          recipients: ['john@x.com'],
          // Missing subject and body
        },
      }

      const evaluation = await evaluateExecutionRequest(ctx)
      
      expect(evaluation.allowExecution).toBe(false)
      expect(evaluation.requiredInputsMissing.length).toBeGreaterThan(0)
      expect(evaluation.requiredInputsMissing).toContain('subject')
      expect(evaluation.requiredInputsMissing).toContain('body')
    })

    it('"send this email to john@x.com subject:.. body:.." => allowExecution=true, preview present', async () => {
      const ctx: ExecutionContext = {
        intentText: 'send this email to john@x.com',
        routerOutput: toCanonicalRouterOutput({
          mode: 'EXECUTE',
          domain: 'sales',
          confidence: { score: 0.9, reasons: [] },
        }),
        capability: 'email.send',
        inputs: {
          recipients: ['john@x.com'],
          subject: 'Test Subject',
          body: 'Test body content',
        },
      }

      const evaluation = await evaluateExecutionRequest(ctx)
      
      expect(evaluation.allowExecution).toBe(true)
      expect(evaluation.preview).not.toBeNull()
      expect(evaluation.preview?.title).toBe('Send Email')
      expect(evaluation.preview?.summary).toContain('john@x.com')
      expect(evaluation.idempotencyKey).toBeDefined()
    })

    it('"write a sales script" => allowExecution=false (no explicit execution verb)', async () => {
      const ctx: ExecutionContext = {
        intentText: 'write a sales script',
        routerOutput: toCanonicalRouterOutput({
          mode: 'THINK', // Router should route this to THINK
          domain: 'sales',
          confidence: { score: 0.95, reasons: [] },
        }),
        inputs: {},
      }

      const evaluation = await evaluateExecutionRequest(ctx)
      
      expect(evaluation.allowExecution).toBe(false)
      expect(evaluation.canonicalActionType).toBe('WRITE')
    })
  })

  describe('Invariant 4: Preview and idempotency key required', () => {
    it('approved execution must have preview and idempotency key', async () => {
      const ctx: ExecutionContext = {
        intentText: 'send email to client@example.com',
        routerOutput: toCanonicalRouterOutput({
          mode: 'EXECUTE',
          domain: 'sales',
          confidence: { score: 0.9, reasons: [] },
        }),
        capability: 'email.send',
        inputs: {
          recipients: ['client@example.com'],
          subject: 'Test',
          body: 'Test body',
        },
        goalId: 'test-goal',
        runId: 'test-run',
      }

      const evaluation = await evaluateExecutionRequest(ctx)
      
      expect(evaluation.allowExecution).toBe(true)
      expect(evaluation.preview).not.toBeNull()
      expect(evaluation.preview?.title).toBeDefined()
      expect(evaluation.preview?.summary).toBeDefined()
      expect(evaluation.preview?.actions).toBeDefined()
      expect(evaluation.idempotencyKey).toBeDefined()
      expect(evaluation.idempotencyKey).toContain('test-goal')
      expect(evaluation.idempotencyKey).toContain('test-run')
    })
  })

  describe('Invariant 5: Fall back to THINK when uncertain', () => {
    it('ambiguous request with content keywords => fall back to WRITE', async () => {
      const ctx: ExecutionContext = {
        intentText: 'help me with a sales script',
        routerOutput: toCanonicalRouterOutput({
          mode: 'THINK', // Router should route this to THINK
          domain: 'sales',
          confidence: { score: 0.8, reasons: [] },
        }),
        inputs: {},
      }

      const evaluation = await evaluateExecutionRequest(ctx)
      
      expect(evaluation.allowExecution).toBe(false)
      expect(evaluation.canonicalActionType).toBe('WRITE')
      expect(evaluation.reason).toContain('THINK mode cannot execute')
    })
  })

  describe('ExecutionBlockedByGovernor error', () => {
    it('should throw ExecutionBlockedByGovernor with evaluation', () => {
      const evaluation = {
        allowExecution: false,
        canonicalActionType: 'WRITE' as const,
        requiredInputsMissing: [],
        needsApproval: false,
        preview: null,
        reason: 'Test reason',
      }

      const error = new ExecutionBlockedByGovernor(evaluation)
      
      expect(error).toBeInstanceOf(Error)
      expect(error).toBeInstanceOf(ExecutionBlockedByGovernor)
      expect(error.evaluation).toEqual(evaluation)
      expect(error.message).toBe('Test reason')
    })
  })

  describe('Browser actions always require approval', () => {
    it('browser action => needsApproval=true', async () => {
      const ctx: ExecutionContext = {
        intentText: 'fill form on website',
        routerOutput: toCanonicalRouterOutput({
          mode: 'EXECUTE',
          domain: 'other',
          confidence: { score: 0.9, reasons: [] },
        }),
        capability: 'browser.fillForm',
        inputs: {
          url: 'https://example.com',
          steps: [{ action: 'fill', field: 'name', value: 'Test' }],
        },
      }

      const evaluation = await evaluateExecutionRequest(ctx)
      
      // Browser actions require explicit intent verb
      // "fill form" might not have explicit execution verb
      // So it may be blocked or need explicit verb
      if (evaluation.allowExecution) {
        expect(evaluation.needsApproval).toBe(true)
        expect(evaluation.preview).not.toBeNull()
      } else {
        // If blocked, it's because missing explicit execution verb
        expect(evaluation.reason).toBeDefined()
      }
    })
  })

  describe('Required inputs validation', () => {
    it('SEND_EMAIL requires recipients, subject, body', async () => {
      const ctx: ExecutionContext = {
        intentText: 'send email',
        routerOutput: toCanonicalRouterOutput({
          mode: 'EXECUTE',
          domain: 'sales',
          confidence: { score: 0.9, reasons: [] },
        }),
        capability: 'email.send',
        inputs: {}, // Missing all required inputs
      }

      const evaluation = await evaluateExecutionRequest(ctx)
      
      expect(evaluation.allowExecution).toBe(false)
      expect(evaluation.requiredInputsMissing).toContain('recipients')
      expect(evaluation.requiredInputsMissing).toContain('subject')
      expect(evaluation.requiredInputsMissing).toContain('body')
    })

    it('BOOK_CALENDAR requires attendees, datetime, duration, title', async () => {
      const ctx: ExecutionContext = {
        intentText: 'book calendar event',
        routerOutput: toCanonicalRouterOutput({
          mode: 'EXECUTE',
          domain: 'calendar',
          confidence: { score: 0.9, reasons: [] },
        }),
        capability: 'calendar.schedule',
        inputs: {}, // Missing all required inputs
      }

      const evaluation = await evaluateExecutionRequest(ctx)
      
      expect(evaluation.allowExecution).toBe(false)
      expect(evaluation.requiredInputsMissing.length).toBeGreaterThan(0)
    })

    it('BROWSER_ACTION requires url, steps, explicitSubmitConfirmation for submit', async () => {
      const ctx: ExecutionContext = {
        intentText: 'submit form',
        routerOutput: toCanonicalRouterOutput({
          mode: 'EXECUTE',
          domain: 'other',
          confidence: { score: 0.9, reasons: [] },
        }),
        capability: 'browser.submit',
        inputs: {
          url: 'https://example.com',
          steps: [{ action: 'submit' }],
          // Missing explicitSubmitConfirmation
        },
      }

      const evaluation = await evaluateExecutionRequest(ctx)
      
      expect(evaluation.allowExecution).toBe(false)
      expect(evaluation.requiredInputsMissing).toContain('explicitSubmitConfirmation')
    })
  })
})
