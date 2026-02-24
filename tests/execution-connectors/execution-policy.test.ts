/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Execution Policy Tests
 * 
 * Tests for protocol safety gates.
 */

import { describe, it, expect } from 'vitest'
import {
  computeExecutionPermission,
  type ExecutionPolicyInput,
} from '@/lib/execution-connectors/execution-policy'

describe('Execution Policy', () => {
  describe('Guardian Mode Gates', () => {
    it('should block destructive actions when guardian degraded', () => {
      const input: ExecutionPolicyInput = {
        guardianMode: 'degraded',
        intendedAdapterActions: [
          { systemName: 'jira', action: 'close_ticket', params: {} },
          { systemName: 'jira', action: 'comment', params: {} },
        ],
        connectionStatus: 'active',
      }

      const result = computeExecutionPermission(input)

      expect(result.allowedActions).toContain('comment') // Proof propagation allowed
      expect(result.blockedActions.some((b) => b.action === 'close_ticket')).toBe(true)
      expect(result.reasonCodes).toContain('guardian_degraded')
    })

    it('should block all actions when guardian halted', () => {
      const input: ExecutionPolicyInput = {
        guardianMode: 'halted',
        intendedAdapterActions: [
          { systemName: 'jira', action: 'comment', params: {} },
        ],
        connectionStatus: 'active',
      }

      const result = computeExecutionPermission(input)

      expect(result.allowedActions.length).toBe(0)
      expect(result.reasonCodes).toContain('guardian_halted')
    })
  })

  describe('Finality Gates', () => {
    it('should block destructive actions when finality is soft', () => {
      const input: ExecutionPolicyInput = {
        guardianMode: 'normal',
        operationalState: {
          finality: 'soft',
          authorityStage: 'advisory',
        },
        workflowExecutionMode: 'execute',
        intendedAdapterActions: [
          { systemName: 'jira', action: 'close_ticket', params: {} },
          { systemName: 'jira', action: 'comment', params: {} },
        ],
        connectionStatus: 'active',
      }

      const result = computeExecutionPermission(input)

      expect(result.allowedActions).toContain('comment')
      expect(result.blockedActions.some((b) => b.action === 'close_ticket')).toBe(true)
      expect(result.reasonCodes).toContain('finality_too_low')
    })

    it('should allow destructive actions when enforce + native authority', () => {
      const input: ExecutionPolicyInput = {
        guardianMode: 'normal',
        operationalState: {
          finality: 'firm',
          authorityStage: 'native',
        },
        workflowExecutionMode: 'enforce',
        intendedAdapterActions: [
          { systemName: 'jira', action: 'close_ticket', params: {} },
        ],
        connectionStatus: 'active',
      }

      const result = computeExecutionPermission(input)

      expect(result.allowedActions).toContain('close_ticket')
      expect(result.blockedActions.length).toBe(0)
    })
  })

  describe('Assumed/Reliance Gates', () => {
    it('should block business operations when assumed=true', () => {
      const input: ExecutionPolicyInput = {
        guardianMode: 'normal',
        operationalState: {
          finality: 'irreversible',
          assumed: true,
        },
        intendedAdapterActions: [
          { systemName: 'jira', action: 'close_ticket', params: {} },
          { systemName: 'jira', action: 'comment', params: {} },
        ],
        connectionStatus: 'active',
      }

      const result = computeExecutionPermission(input)

      expect(result.allowedActions).toContain('comment') // Reference-only allowed
      expect(result.blockedActions.some((b) => b.action === 'close_ticket')).toBe(true)
      expect(result.reasonCodes).toContain('assumed_state')
    })

    it('should block business operations when reliance=must_rely', () => {
      const input: ExecutionPolicyInput = {
        guardianMode: 'normal',
        operationalState: {
          finality: 'irreversible',
          reliance: 'must_rely',
        },
        intendedAdapterActions: [
          { systemName: 'jira', action: 'close_ticket', params: {} },
          { systemName: 'jira', action: 'comment', params: {} },
        ],
        connectionStatus: 'active',
      }

      const result = computeExecutionPermission(input)

      expect(result.allowedActions).toContain('comment')
      expect(result.blockedActions.some((b) => b.action === 'close_ticket')).toBe(true)
      expect(result.reasonCodes).toContain('must_rely')
    })
  })

  describe('Canonical Gates', () => {
    it('should block destructive actions when not canonical', () => {
      const input: ExecutionPolicyInput = {
        guardianMode: 'normal',
        operationalState: {
          finality: 'irreversible',
          canonical: false,
        },
        intendedAdapterActions: [
          { systemName: 'jira', action: 'close_ticket', params: {} },
          { systemName: 'jira', action: 'comment', params: {} },
        ],
        connectionStatus: 'active',
      }

      const result = computeExecutionPermission(input)

      expect(result.allowedActions).toContain('comment')
      expect(result.blockedActions.some((b) => b.action === 'close_ticket')).toBe(true)
      expect(result.reasonCodes).toContain('non_canonical')
    })
  })

  describe('Connection Status', () => {
    it('should return connect_required when connection not active', () => {
      const input: ExecutionPolicyInput = {
        guardianMode: 'normal',
        intendedAdapterActions: [
          { systemName: 'jira', action: 'comment', params: {} },
        ],
        connectionStatus: 'revoked',
      }

      const result = computeExecutionPermission(input)

      expect(result.allowedActions.length).toBe(0)
      expect(result.reasonCodes).toContain('connect_required')
    })
  })
})
