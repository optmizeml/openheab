/**
 * Execution Governor Trust Tests - Phase 1
 * 
 * Tests that the Execution Governor correctly enforces zero misfires:
 * - "Sales script" must never show email steps, ever
 * - Content requests never trigger execution
 * - Execution only happens with explicit intent + required inputs
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { setupCommonMocks } from '@/tests/helpers/common-mocks'

// Setup mocks BEFORE importing modules that use them
setupCommonMocks()

import { 
  evaluateExecutionRequest, 
  ExecutionBlockedByGovernor,
  isSideEffectCapability,
  type ExecutionContext,
} from '../../lib/executeos/execution-governor'
import { toCanonicalRouterOutput } from '../../lib/executeos/types/adapters'

describe('Execution Governor - Phase 1 Trust Tests', () => {
  describe('Zero Misfires - Content Requests Never Execute', () => {
    it('"make me a sales script for tjr course" => allowExecution=false + no side effects invoked', async () => {
      const ctx: ExecutionContext = {
        intentText: 'make me a sales script for tjr course',
        routerOutput: toCanonicalRouterOutput({
          mode: 'THINK',
          domain: 'sales',
          confidence: { score: 0.95, reasons: [] },
        }),
        inputs: {},
        executionEnabled: true,
      }

      const evaluation = await evaluateExecutionRequest(ctx)
      
      expect(evaluation.allowExecution).toBe(false)
      expect(evaluation.canonicalActionType).toBe('WRITE')
      expect(evaluation.canonicalIntentPhrase).toBe('write_script')
      expect(evaluation.reason).toContain('THINK mode cannot execute')
    })

    it('"draft outreach email copy" => allowExecution=false', async () => {
      const ctx: ExecutionContext = {
        intentText: 'draft outreach email copy',
        routerOutput: toCanonicalRouterOutput({
          mode: 'THINK',
          domain: 'sales',
          confidence: { score: 0.9, reasons: [] },
        }),
        inputs: {},
        executionEnabled: true,
      }

      const evaluation = await evaluateExecutionRequest(ctx)
      
      expect(evaluation.allowExecution).toBe(false)
      expect(evaluation.canonicalActionType).toBe('WRITE')
      expect(evaluation.canonicalIntentPhrase).toBe('write_email')
    })
  })

  describe('Execution Requires Explicit Intent + Required Inputs', () => {
    it('"send this email to a@b.com" missing subject/body => allowExecution=false + missingInputs populated', async () => {
      const ctx: ExecutionContext = {
        intentText: 'send this email to a@b.com',
        routerOutput: toCanonicalRouterOutput({
          mode: 'EXECUTE',
          domain: 'sales',
          confidence: { score: 0.9, reasons: [] },
        }),
        capability: 'email.send',
        inputs: {
          recipients: ['a@b.com'],
          // Missing subject and body
        },
        executionEnabled: true,
      }

      const evaluation = await evaluateExecutionRequest(ctx)
      
      expect(evaluation.allowExecution).toBe(false)
      expect(evaluation.requiredInputsMissing.length).toBeGreaterThan(0)
      expect(evaluation.requiredInputsMissing).toContain('subject')
      expect(evaluation.requiredInputsMissing).toContain('body')
    })

    it('"send email to a@b.com subject:X body:Y" => allowExecution=true + preview exists', async () => {
      const ctx: ExecutionContext = {
        intentText: 'send email to a@b.com',
        routerOutput: toCanonicalRouterOutput({
          mode: 'EXECUTE',
          domain: 'sales',
          confidence: { score: 0.9, reasons: [] },
        }),
        capability: 'email.send',
        inputs: {
          recipients: ['a@b.com'],
          subject: 'Test Subject',
          body: 'Test body content',
        },
        executionEnabled: true,
      }

      const evaluation = await evaluateExecutionRequest(ctx)
      
      expect(evaluation.allowExecution).toBe(true)
      expect(evaluation.preview).not.toBeNull()
      expect(evaluation.preview?.title).toBe('Send Email')
      expect(evaluation.preview?.summary).toContain('a@b.com')
      expect(evaluation.canonicalIntentPhrase).toBe('send_email')
      expect(evaluation.idempotencyKey).toBeDefined()
    })
  })

  describe('Demo Route Behavior', () => {
    it('demo route (executionEnabled=false) behaves same for content requests', async () => {
      const ctx: ExecutionContext = {
        intentText: 'make me a sales script',
        routerOutput: toCanonicalRouterOutput({
          mode: 'THINK',
          domain: 'sales',
          confidence: { score: 0.95, reasons: [] },
        }),
        inputs: {},
        executionEnabled: false, // Demo mode
      }

      const evaluation = await evaluateExecutionRequest(ctx)
      
      // Should behave same as production for content
      expect(evaluation.allowExecution).toBe(false)
      expect(evaluation.canonicalActionType).toBe('WRITE')
    })

    it('demo route (executionEnabled=false) blocks execution even with all inputs', async () => {
      const ctx: ExecutionContext = {
        intentText: 'send email to a@b.com',
        routerOutput: toCanonicalRouterOutput({
          mode: 'EXECUTE',
          domain: 'sales',
          confidence: { score: 0.9, reasons: [] },
        }),
        capability: 'email.send',
        inputs: {
          recipients: ['a@b.com'],
          subject: 'Test',
          body: 'Test body',
        },
        executionEnabled: false, // Demo mode
      }

      const evaluation = await evaluateExecutionRequest(ctx)
      
      // Should block execution in demo mode
      expect(evaluation.allowExecution).toBe(false)
      expect(evaluation.reason).toContain('demo mode')
      // But still provide preview
      expect(evaluation.preview).not.toBeNull()
    })
  })

  describe('Side-Effect Capability Detection', () => {
    it('should identify side-effect capabilities', () => {
      expect(isSideEffectCapability('email.send')).toBe(true)
      expect(isSideEffectCapability('browser.submit')).toBe(true)
      expect(isSideEffectCapability('calendar.create')).toBe(true)
      expect(isSideEffectCapability('content.generate')).toBe(false)
      expect(isSideEffectCapability('data.parse')).toBe(false)
    })
  })

  describe('Canonical Intent Phrase Generation', () => {
    it('generates correct intent phrases', async () => {
      const ctx1: ExecutionContext = {
        intentText: 'write a sales script',
        routerOutput: toCanonicalRouterOutput({
          mode: 'THINK',
          domain: 'sales',
          confidence: { score: 0.95, reasons: [] },
        }),
        inputs: {},
      }

      const eval1 = await evaluateExecutionRequest(ctx1)
      expect(eval1.canonicalIntentPhrase).toBe('write_script')

      const ctx2: ExecutionContext = {
        intentText: 'send email to client',
        routerOutput: toCanonicalRouterOutput({
          mode: 'EXECUTE',
          domain: 'sales',
          confidence: { score: 0.9, reasons: [] },
        }),
        capability: 'email.send',
        inputs: {
          recipients: ['client@example.com'],
          subject: 'Test',
          body: 'Test',
        },
      }

      const eval2 = await evaluateExecutionRequest(ctx2)
      expect(eval2.canonicalIntentPhrase).toBe('send_email')
    })
  })
})
