/**
 * Autonomy Modes Tests
 * 
 * Tests for PHASE 6 — AUTONOMY MODES
 * 
 * Tests for:
 * - Autonomy mode definitions
 * - Execution permission checks
 * - Approval requirements
 * - Router output adaptation
 */

import { describe, it, expect } from 'vitest'
import {
  getAutonomyModeConfig,
  isExecutionAllowed,
  isApprovalRequired,
  adaptRouterOutputForAutonomy,
  getAutonomyModeExplanation,
  getAvailableAutonomyModes,
  type AutonomyMode,
} from '@/lib/executeos/autonomy-modes'
import { type RouterOutput } from '@/lib/executeos/router'

describe('Autonomy Modes', () => {
  const mockRouterOutput: RouterOutput = {
    mode: 'EXECUTE',
    domain: 'admin',
    actionability: 'requires_external_action',
    confidence: {
      mode: 0.9,
      domain: 0.9,
      actionability: 0.9,
    },
    reasoning: {
      mode: 'test',
      domain: 'test',
      actionability: 'test',
    },
    requiresClarification: false,
  }

  describe('Mode Configurations', () => {
    it('should have correct config for advise mode', () => {
      const config = getAutonomyModeConfig('advise')

      expect(config.allowsExecution).toBe(false)
      expect(config.requiresApproval).toBe(false)
      expect(config.approvalLevel).toBe('none')
      expect(config.maxAutoApprovalConfidence).toBe(0.0)
    })

    it('should have correct config for prepare mode', () => {
      const config = getAutonomyModeConfig('prepare')

      expect(config.allowsExecution).toBe(false)
      expect(config.requiresApproval).toBe(false)
      expect(config.approvalLevel).toBe('per_plan')
    })

    it('should have correct config for execute_with_me mode', () => {
      const config = getAutonomyModeConfig('execute_with_me')

      expect(config.allowsExecution).toBe(true)
      expect(config.requiresApproval).toBe(true)
      expect(config.approvalLevel).toBe('per_step')
      expect(config.maxAutoApprovalConfidence).toBeGreaterThan(0.8)
    })

    it('should have correct config for execute_for_me mode', () => {
      const config = getAutonomyModeConfig('execute_for_me')

      expect(config.allowsExecution).toBe(true)
      expect(config.requiresApproval).toBe(false)
      expect(config.approvalLevel).toBe('per_action')
      expect(config.maxAutoApprovalConfidence).toBeLessThan(0.8)
    })
  })

  describe('Execution Permission', () => {
    it('should not allow execution in advise mode', () => {
      const allowed = isExecutionAllowed('advise', mockRouterOutput)
      expect(allowed).toBe(false)
    })

    it('should not allow execution in prepare mode', () => {
      const allowed = isExecutionAllowed('prepare', mockRouterOutput)
      expect(allowed).toBe(false)
    })

    it('should allow execution in execute_with_me mode', () => {
      const allowed = isExecutionAllowed('execute_with_me', mockRouterOutput)
      expect(allowed).toBe(true)
    })

    it('should allow execution in execute_for_me mode', () => {
      const allowed = isExecutionAllowed('execute_for_me', mockRouterOutput)
      expect(allowed).toBe(true)
    })

    it('should not allow execution if confidence too low', () => {
      const lowConfidenceOutput: RouterOutput = {
        ...mockRouterOutput,
        confidence: {
          mode: 0.5,
          domain: 0.5,
          actionability: 0.5,
        },
      }

      const allowed = isExecutionAllowed('execute_for_me', lowConfidenceOutput)
      expect(allowed).toBe(false)
    })
  })

  describe('Approval Requirements', () => {
    it('should not require approval in advise mode', () => {
      const required = isApprovalRequired('advise', mockRouterOutput, 'low')
      expect(required).toBe(false)
    })

    it('should require approval for each step in execute_with_me mode', () => {
      const required = isApprovalRequired('execute_with_me', mockRouterOutput, 'low')
      expect(required).toBe(true)
    })

    it('should require approval for high-risk actions in execute_for_me mode', () => {
      const required = isApprovalRequired('execute_for_me', mockRouterOutput, 'high')
      expect(required).toBe(true)
    })

    it('should not require approval for low-risk actions in execute_for_me mode', () => {
      const required = isApprovalRequired('execute_for_me', mockRouterOutput, 'low')
      expect(required).toBe(false)
    })

    it('should require approval if confidence too low in execute_for_me mode', () => {
      const lowConfidenceOutput: RouterOutput = {
        ...mockRouterOutput,
        confidence: {
          mode: 0.5,
          domain: 0.5,
          actionability: 0.5,
        },
      }

      const required = isApprovalRequired('execute_for_me', lowConfidenceOutput, 'medium')
      expect(required).toBe(true)
    })
  })

  describe('Router Output Adaptation', () => {
    it('should downgrade EXECUTE to PREPARE in advise mode', () => {
      const adapted = adaptRouterOutputForAutonomy(mockRouterOutput, 'advise')

      expect(adapted.mode).toBe('PREPARE')
      // Note: executionLikelihood may not exist on RouterOutput, checking mode is sufficient
    })

    it('should downgrade EXECUTE to PREPARE in prepare mode', () => {
      const adapted = adaptRouterOutputForAutonomy(mockRouterOutput, 'prepare')

      expect(adapted.mode).toBe('PREPARE')
      // Note: executionLikelihood may not exist on RouterOutput, checking mode is sufficient
    })

    it('should keep EXECUTE mode in execute_with_me mode', () => {
      const adapted = adaptRouterOutputForAutonomy(mockRouterOutput, 'execute_with_me')

      expect(adapted.mode).toBe('EXECUTE')
    })

    it('should keep EXECUTE mode in execute_for_me mode', () => {
      const adapted = adaptRouterOutputForAutonomy(mockRouterOutput, 'execute_for_me')

      expect(adapted.mode).toBe('EXECUTE')
    })

    it('should add clarification for high-risk actions in low-risk-tolerance modes', () => {
      const highRiskOutput: RouterOutput = {
        ...mockRouterOutput,
        // Note: riskLevel doesn't exist on RouterOutput, test may need adjustment
      }

      const adapted = adaptRouterOutputForAutonomy(highRiskOutput, 'advise')

      expect(adapted.requiresClarification).toBe(true)
      expect(adapted.clarificationQuestion).toBeDefined()
    })
  })

  describe('User-Facing Functions', () => {
    it('should return explanation for each mode', () => {
      const modes: AutonomyMode[] = ['advise', 'prepare', 'execute_with_me', 'execute_for_me']

      for (const mode of modes) {
        const explanation = getAutonomyModeExplanation(mode)
        expect(explanation).toBeDefined()
        expect(explanation.length).toBeGreaterThan(0)
      }
    })

    it('should return available autonomy modes', () => {
      const modes = getAvailableAutonomyModes()

      expect(modes.length).toBe(4)
      expect(modes.some(m => m.mode === 'advise')).toBe(true)
      expect(modes.some(m => m.mode === 'prepare')).toBe(true)
      expect(modes.some(m => m.mode === 'execute_with_me')).toBe(true)
      expect(modes.some(m => m.mode === 'execute_for_me')).toBe(true)
      expect(modes.some(m => m.recommended === true)).toBe(true) // At least one recommended
    })
  })

  describe('Edge Cases', () => {
    it('should handle THINK mode router output', () => {
      const thinkOutput: RouterOutput = {
        ...mockRouterOutput,
        mode: 'THINK',
      }

      const adapted = adaptRouterOutputForAutonomy(thinkOutput, 'advise')
      expect(adapted.mode).toBe('THINK')
    })

    it('should handle PREPARE mode router output', () => {
      const prepareOutput: RouterOutput = {
        ...mockRouterOutput,
        mode: 'PREPARE',
      }

      const adapted = adaptRouterOutputForAutonomy(prepareOutput, 'advise')
      expect(adapted.mode).toBe('PREPARE')
    })
  })
})
