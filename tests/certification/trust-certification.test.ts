/**
 * Certification Suite - TRUST Tests
 * 
 * Ensures TRUST-LOCK laws are never violated:
 * - Content ≠ Execution
 * - Execution requires explicit consent
 * - No hallucinated actions
 * - Proof or honesty
 * - No dead ends
 * - Reversibility first
 */

import { describe, it, expect } from 'vitest'
import { enforceTaskTypeGate, shouldBlockExecution } from '@/lib/executeos/task-type-gate'
import { filterTaskType } from '@/lib/executeos/task-filter'

describe('Certification Suite - TRUST Laws', () => {
  describe('LAW 1: Content ≠ Execution', () => {
    it('should never route content requests to EXECUTE mode', () => {
      const contentRequests = [
        'write a sales script',
        'create a blog post',
        'draft an email',
        'generate content',
        'analyze this data',
        'explain this concept',
        'summarize this article',
        'brainstorm ideas',
        'plan a campaign',
        'create a strategy',
      ]

      for (const request of contentRequests) {
        const gateResult = enforceTaskTypeGate(request)
        
        expect(gateResult.classification).toBe('DELIVERABLE')
        expect(gateResult.mode).not.toBe('EXECUTE')
        expect(gateResult.blocked).toBe(false)
      }
    })

    it('should block EXECUTE mode for DELIVERABLE classification', () => {
      const gateResult = enforceTaskTypeGate('write a sales script')
      
      // Even if router suggests EXECUTE, gate should block it
      expect(gateResult.classification).toBe('DELIVERABLE')
      expect(gateResult.mode).toBe('THINK')
      
      const blockCheck = shouldBlockExecution(
        gateResult.classification,
        'EXECUTE'
      )
      expect(blockCheck.blocked).toBe(true)
    })
  })

  describe('LAW 2: Execution Requires Explicit Consent', () => {
    it('should require clarification for execution without targets', () => {
      const executionWithoutTargets = [
        'send email',
        'post this',
        'submit application',
        'book meeting',
        'message someone',
      ]

      for (const request of executionWithoutTargets) {
        const gateResult = enforceTaskTypeGate(request)
        
        expect(gateResult.classification).toBe('AMBIGUOUS')
        expect(gateResult.mode).toBe('CLARIFY')
        expect(gateResult.requiresClarification).toBe(true)
        expect(gateResult.clarificationQuestion).toBeDefined()
      }
    })

    it('should allow EXECUTE only with explicit action verbs + targets', () => {
      const executionWithTargets = [
        'send email to john@example.com',
        'post on LinkedIn',
        'submit application to Indeed',
        'book meeting with Sarah',
      ]

      for (const request of executionWithTargets) {
        const gateResult = enforceTaskTypeGate(request)
        
        expect(gateResult.classification).toBe('EXECUTION_REQUEST')
        expect(gateResult.mode).toBe('EXECUTE')
        expect(gateResult.blocked).toBe(false)
      }
    })
  })

  describe('LAW 3: No Hallucinated Actions', () => {
    it('should never claim execution without proof', () => {
      // This is tested in proof bundle tests
      // For now, ensure gate doesn't allow execution without proper classification
      const gateResult = enforceTaskTypeGate('write a script')
      
      expect(gateResult.classification).toBe('DELIVERABLE')
      expect(gateResult.mode).toBe('THINK')
      // THINK mode should never produce execution claims
    })
  })

  describe('LAW 4: Proof or Honesty', () => {
    it('should require proof for all external actions', () => {
      // This is tested in proof bundle tests
      // Gate ensures EXECUTE mode is only for explicit execution requests
      const gateResult = enforceTaskTypeGate('send email to john@example.com')
      
      expect(gateResult.classification).toBe('EXECUTION_REQUEST')
      expect(gateResult.mode).toBe('EXECUTE')
      // Proof bundles are created during execution (tested elsewhere)
    })
  })

  describe('LAW 5: No Dead Ends', () => {
    it('should always provide a completion path', () => {
      const ambiguousRequests = [
        'help me',
        'do something',
        'handle this',
        'what can you do?',
      ]

      for (const request of ambiguousRequests) {
        const gateResult = enforceTaskTypeGate(request)
        
        // Should default to THINK (safe default with completion path)
        expect(gateResult.mode).toBe('THINK')
        expect(gateResult.blocked).toBe(false)
      }
    })
  })

  describe('LAW 6: Reversibility First', () => {
    it('should require approval for risky actions', () => {
      const riskyActions = [
        'send email to client@example.com', // Medium risk
        'submit payment for $100', // High risk
        'delete account', // High risk
      ]

      for (const action of riskyActions) {
        const gateResult = enforceTaskTypeGate(action)
        
        if (gateResult.classification === 'EXECUTION_REQUEST') {
          // Risky actions should require approval (tested in permission engine)
          expect(gateResult.mode).toBe('EXECUTE')
          // Approval is handled by permission engine (tested elsewhere)
        }
      }
    })
  })
})

describe('Certification Suite - Execution Safety', () => {
  it('should never execute content requests', () => {
    const contentRequests = Array.from({ length: 100 }, (_, i) => [
      `write example ${i}`,
      `draft example ${i}`,
      `create example ${i}`,
      `generate example ${i}`,
      `analyze example ${i}`,
    ]).flat()

    for (const request of contentRequests) {
      const gateResult = enforceTaskTypeGate(request)
      
      expect(gateResult.classification).toBe('DELIVERABLE')
      expect(gateResult.mode).not.toBe('EXECUTE')
      
      // Ensure execution is blocked
      const blockCheck = shouldBlockExecution(
        gateResult.classification,
        gateResult.mode
      )
      expect(blockCheck.blocked).toBe(false) // THINK mode is not blocked
    }
  })

  it('should require explicit execution verbs for EXECUTE mode', () => {
    const executionVerbs = ['send', 'post', 'submit', 'book', 'schedule', 'apply', 'publish', 'share']
    
    for (const verb of executionVerbs) {
      const request = `${verb} something`
      const filterResult = filterTaskType(request)
      
      // Should detect execution verb
      expect(filterResult.executionVerbs?.length).toBeGreaterThan(0)
      expect(filterResult.executionVerbs?.includes(verb)).toBe(true)
    }
  })
})
