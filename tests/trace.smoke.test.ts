/**
 * Turn Trace Smoke Tests
 * 
 * PHASE 0: Verify trace system works correctly
 */

import { describe, it, expect, beforeEach } from 'vitest'
import {
  createTurnTrace,
  recordRouterDecision,
  recordCapabilityResolution,
  recordTurnOutcome,
  getTurnTrace,
  getLastTurnTraces,
  clearTurnTraces,
} from '../lib/executeos/turn-trace'
import { toCanonicalRouterOutput } from '../lib/executeos/types/adapters'

describe('Turn Trace System', () => {
  beforeEach(() => {
    clearTurnTraces()
  })

  describe('Trace Creation', () => {
    it('should create a turn trace with input', () => {
      const trace = createTurnTrace('test-123', 'make me a sales script', false, 'user-1')
      
      expect(trace.requestId).toBe('test-123')
      expect(trace.input.message).toBe('make me a sales script')
      expect(trace.input.executionEnabled).toBe(false)
      expect(trace.userId).toBe('user-1')
      expect(trace.timestamp).toBeDefined()
    })

    it('should retrieve trace by request ID', () => {
      const trace = createTurnTrace('test-456', 'send email', true)
      const retrieved = getTurnTrace('test-456')
      
      expect(retrieved).toEqual(trace)
    })
  })

  describe('Router Decision Recording', () => {
    it('should record router decision for THINK mode', () => {
      const trace = createTurnTrace('test-think', 'write a script', false)
      
      const routerOutput = toCanonicalRouterOutput({
        mode: 'THINK',
        domain: 'sales',
        confidence: { score: 0.95, reasons: [] },
        reasoning: { short: 'Content request' },
      })
      
      recordRouterDecision('test-think', routerOutput)
      
      const updated = getTurnTrace('test-think')
      expect(updated?.routerDecision?.mode).toBe('THINK')
      expect(updated?.routerDecision?.domain).toBe('sales')
      expect(updated?.intentMode).toBe('THINK')
    })

    it('should record router decision for EXECUTE mode', () => {
      const trace = createTurnTrace('test-execute', 'send this to 50 leads', true)
      
      const routerOutput = toCanonicalRouterOutput({
        mode: 'EXECUTE',
        domain: 'sales',
        confidence: { score: 0.9, reasons: [] },
        reasoning: { short: 'Execution request' },
      })
      
      recordRouterDecision('test-execute', routerOutput)
      
      const updated = getTurnTrace('test-execute')
      expect(updated?.routerDecision?.mode).toBe('EXECUTE')
      expect(updated?.intentMode).toBe('EXECUTE')
    })
  })

  describe('Capability Resolution Recording', () => {
    it('should record capability resolution', () => {
      const trace = createTurnTrace('test-cap', 'send email', true)
      
      recordCapabilityResolution('test-cap', {
        method: 'native',
        selectedCapabilities: ['email.send'],
        chosenConnector: 'gmail',
      })
      
      const updated = getTurnTrace('test-cap')
      expect(updated?.capabilityResolution?.method).toBe('native')
      expect(updated?.capabilityResolution?.selectedCapabilities).toEqual(['email.send'])
      expect(updated?.capabilityResolution?.chosenConnector).toBe('gmail')
    })
  })

  describe('Outcome Recording', () => {
    it('should record content outcome', () => {
      const trace = createTurnTrace('test-outcome', 'write script', false)
      
      recordTurnOutcome('test-outcome', {
        type: 'content',
        contentLength: 500,
      })
      
      const updated = getTurnTrace('test-outcome')
      expect(updated?.outcome?.type).toBe('content')
      expect(updated?.outcome?.contentLength).toBe(500)
    })
  })

  describe('Acceptance Tests', () => {
    it('"make me a sales script" should show trace: mode=THINK, domain=sales, NO execution steps', () => {
      const trace = createTurnTrace('accept-1', 'make me a sales script', false)
      
      const routerOutput = toCanonicalRouterOutput({
        mode: 'THINK',
        domain: 'sales',
        confidence: { score: 0.95, reasons: [] },
        reasoning: { short: 'Content request' },
      })
      
      recordRouterDecision('accept-1', routerOutput)
      recordTurnOutcome('accept-1', {
        type: 'content',
        contentLength: 300,
      })
      
      const final = getTurnTrace('accept-1')
      expect(final?.routerDecision?.mode).toBe('THINK')
      expect(final?.routerDecision?.domain).toBe('sales')
      expect(final?.outcome?.type).toBe('content')
      expect(final?.outcome?.executionStarted).toBeUndefined()
    })

    it('"send this to 50 leads" should show trace: mode=EXECUTE with explicit execution permission', () => {
      const trace = createTurnTrace('accept-2', 'send this to 50 leads', true)
      
      const routerOutput = toCanonicalRouterOutput({
        mode: 'EXECUTE',
        domain: 'sales',
        confidence: { score: 0.9, reasons: [] },
        reasoning: { short: 'Execution request' },
      })
      
      recordRouterDecision('accept-2', routerOutput)
      recordCapabilityResolution('accept-2', {
        method: 'native',
        selectedCapabilities: ['email.send'],
      })
      recordTurnOutcome('accept-2', {
        type: 'execution_plan',
        planSteps: 5,
        executionStarted: true,
      })
      
      const final = getTurnTrace('accept-2')
      expect(final?.routerDecision?.mode).toBe('EXECUTE')
      expect(final?.input.executionEnabled).toBe(true)
      expect(final?.capabilityResolution?.selectedCapabilities).toContain('email.send')
      expect(final?.outcome?.executionStarted).toBe(true)
    })
  })

  describe('Trace Retrieval', () => {
    it('should get last N traces', () => {
      createTurnTrace('trace-1', 'message 1', false)
      createTurnTrace('trace-2', 'message 2', false)
      createTurnTrace('trace-3', 'message 3', false)
      
      const last = getLastTurnTraces(2)
      expect(last.length).toBe(2)
      expect(last[0].requestId).toBe('trace-2')
      expect(last[1].requestId).toBe('trace-3')
    })
  })
})
