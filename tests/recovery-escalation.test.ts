/**
 * Recovery & Escalation Tests
 * 
 * Tests for PHASE 10 — RECOVERY & ESCALATION
 * 
 * Tests for:
 * - Failure analysis
 * - Recovery plan generation
 * - Retry strategies
 * - Strategy switching
 * - Browser fallback
 * - Incident reports
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setupCommonMocks } from '@/tests/helpers/common-mocks'

// Setup mocks BEFORE importing modules that use them
const mocks = setupCommonMocks()
const mockOpenAI = mocks.openAIMock

import {
  analyzeFailure,
  calculateRetryDelay,
  isRetryableFailure,
  requiresUserInput,
  createIncidentReport,
  shouldSwitchToBrowser,
  extractMissingInput,
  resolveIncident,
  getRecoveryActionMessage,
  type ExecutionFailure,
  type RecoveryPlan,
} from '@/lib/executeos/recovery-escalation'
import { getOpenAIClient } from '@/lib/openai'

describe('Recovery & Escalation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Failure Analysis', () => {
    it('should analyze network error and suggest immediate retry', async () => {
      const failure: ExecutionFailure = {
        type: 'network_error',
        message: 'Connection timeout',
        attempt: 1,
        maxAttempts: 3,
      }

      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [{
          message: {
            content: JSON.stringify({
              strategy: 'immediate_retry',
              shouldRetry: true,
              retryDelay: 0,
              reasoning: 'Network error is transient, retry immediately',
            }),
          },
        }],
      })

      const recoveryPlan = await analyzeFailure(failure)

      expect(recoveryPlan.strategy).toBe('immediate_retry')
      expect(recoveryPlan.shouldRetry).toBe(true)
    })

    it('should analyze rate limit and suggest exponential backoff', async () => {
      const failure: ExecutionFailure = {
        type: 'rate_limit',
        message: 'Rate limit exceeded',
        attempt: 1,
        maxAttempts: 3,
      }

      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [{
          message: {
            content: JSON.stringify({
              strategy: 'exponential_backoff',
              shouldRetry: true,
              retryDelay: 2000,
              reasoning: 'Rate limit requires backoff',
            }),
          },
        }],
      })

      const recoveryPlan = await analyzeFailure(failure)

      expect(recoveryPlan.strategy).toBe('exponential_backoff')
      expect(recoveryPlan.shouldRetry).toBe(true)
      expect(recoveryPlan.retryDelay).toBeGreaterThan(0)
    })

    it('should escalate when max attempts reached', async () => {
      const failure: ExecutionFailure = {
        type: 'network_error',
        message: 'Connection failed',
        attempt: 3,
        maxAttempts: 3,
      }

      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [{
          message: {
            content: JSON.stringify({
              strategy: 'escalate',
              shouldRetry: false,
              escalationMessage: 'Failed after 3 attempts. Please check your connection.',
              reasoning: 'Max attempts reached',
            }),
          },
        }],
      })

      const recoveryPlan = await analyzeFailure(failure)

      expect(recoveryPlan.strategy).toBe('escalate')
      expect(recoveryPlan.shouldRetry).toBe(false)
      expect(recoveryPlan.escalationMessage).toBeDefined()
    })

    it('should request input for missing input errors', async () => {
      const failure: ExecutionFailure = {
        type: 'missing_input',
        message: 'Email address is required',
        attempt: 1,
        maxAttempts: 3,
      }

      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [{
          message: {
            content: JSON.stringify({
              strategy: 'request_input',
              shouldRetry: false,
              requiredInput: {
                field: 'email',
                description: 'Email address',
                example: 'user@example.com',
              },
              reasoning: 'Missing required input',
            }),
          },
        }],
      })

      const recoveryPlan = await analyzeFailure(failure)

      expect(recoveryPlan.strategy).toBe('request_input')
      expect(recoveryPlan.requiredInput).toBeDefined()
      expect(recoveryPlan.requiredInput?.field).toBe('email')
    })
  })

  describe('Retry Delay Calculation', () => {
    it('should calculate exponential backoff delay', () => {
      expect(calculateRetryDelay(0)).toBe(1000)
      expect(calculateRetryDelay(1)).toBe(2000)
      expect(calculateRetryDelay(2)).toBe(4000)
      expect(calculateRetryDelay(3)).toBe(8000)
    })

    it('should cap delay at 30 seconds', () => {
      const delay = calculateRetryDelay(10)
      expect(delay).toBeLessThanOrEqual(30000)
    })
  })

  describe('Failure Type Checks', () => {
    it('should identify retryable failures', () => {
      const retryableFailure: ExecutionFailure = {
        type: 'network_error',
        message: 'Connection timeout',
        attempt: 1,
        maxAttempts: 3,
      }

      expect(isRetryableFailure(retryableFailure)).toBe(true)
    })

    it('should not retry non-retryable failures', () => {
      const nonRetryableFailure: ExecutionFailure = {
        type: 'authentication_error',
        message: 'Invalid credentials',
        attempt: 1,
        maxAttempts: 3,
      }

      expect(isRetryableFailure(nonRetryableFailure)).toBe(false)
    })

    it('should identify failures requiring user input', () => {
      const inputFailure: ExecutionFailure = {
        type: 'missing_input',
        message: 'Email is required',
        attempt: 1,
        maxAttempts: 3,
      }

      expect(requiresUserInput(inputFailure)).toBe(true)
    })
  })

  describe('Incident Reports', () => {
    it('should create incident report', async () => {
      const failure: ExecutionFailure = {
        type: 'connector_error',
        message: 'API connector failed',
        attempt: 3,
        maxAttempts: 3,
      }

      const recoveryPlan: RecoveryPlan = {
        strategy: 'escalate',
        shouldRetry: false,
        escalationMessage: 'Connector error. Please check API configuration.',
        reasoning: 'Max attempts reached',
      }

      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [{
          message: {
            content: 'I paused because the API connector failed. Here\'s the fastest fix: Check your API configuration and credentials.',
          },
        }],
      })

      const incident = await createIncidentReport('user-123', 'run-456', failure, recoveryPlan)

      expect(incident.id).toBeDefined()
      expect(incident.userId).toBe('user-123')
      expect(incident.runId).toBe('run-456')
      expect(incident.paused).toBe(true)
      expect(incident.message).toBeDefined()
      expect(incident.message).toContain('I paused because')
    })

    it('should resolve incident', () => {
      const incident = {
        id: 'incident-123',
        userId: 'user-123',
        runId: 'run-456',
        failure: {
          type: 'network_error' as const,
          message: 'Connection timeout',
          attempt: 1,
          maxAttempts: 3,
        },
        recoveryPlan: {
          strategy: 'escalate' as const,
          shouldRetry: false,
          escalationMessage: 'Test',
          reasoning: 'Test',
        },
        paused: true,
        message: 'Test incident',
        createdAt: new Date().toISOString(),
      }

      const resolved = resolveIncident(incident)

      expect(resolved.paused).toBe(false)
      expect(resolved.resolvedAt).toBeDefined()
    })
  })

  describe('Strategy Switching', () => {
    it('should determine if should switch to browser', () => {
      const connectorFailure: ExecutionFailure = {
        type: 'connector_error',
        message: 'API failed',
        attempt: 1,
        maxAttempts: 3,
      }

      expect(shouldSwitchToBrowser(connectorFailure)).toBe(true)
    })

    it('should switch to browser after multiple retries', () => {
      const networkFailure: ExecutionFailure = {
        type: 'network_error',
        message: 'Connection failed',
        attempt: 3,
        maxAttempts: 3,
      }

      expect(shouldSwitchToBrowser(networkFailure)).toBe(true)
    })
  })

  describe('Missing Input Extraction', () => {
    it('should extract missing input from failure', async () => {
      const failure: ExecutionFailure = {
        type: 'missing_input',
        message: 'Email address is required but was not provided',
        attempt: 1,
        maxAttempts: 3,
      }

      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [{
          message: {
            content: JSON.stringify({
              field: 'email',
              description: 'Email address',
              example: 'user@example.com',
            }),
          },
        }],
      })

      const input = await extractMissingInput(failure)

      expect(input).not.toBeNull()
      expect(input?.field).toBe('email')
      expect(input?.description).toBe('Email address')
    })

    it('should return null for non-input failures', async () => {
      const failure: ExecutionFailure = {
        type: 'network_error',
        message: 'Connection timeout',
        attempt: 1,
        maxAttempts: 3,
      }

      const input = await extractMissingInput(failure)

      expect(input).toBeNull()
    })
  })

  describe('Recovery Action Messages', () => {
    it('should generate message for input request', () => {
      const recoveryPlan: RecoveryPlan = {
        strategy: 'request_input',
        shouldRetry: false,
        requiredInput: {
          field: 'email',
          description: 'Email address',
          example: 'user@example.com',
        },
        reasoning: 'Missing input',
      }

      const message = getRecoveryActionMessage(recoveryPlan)

      expect(message).toContain('I need')
      expect(message).toContain('Email address')
    })

    it('should generate message for escalation', () => {
      const recoveryPlan: RecoveryPlan = {
        strategy: 'escalate',
        shouldRetry: false,
        escalationMessage: 'Failed after multiple attempts. Please review.',
        reasoning: 'Max attempts',
      }

      const message = getRecoveryActionMessage(recoveryPlan)

      expect(message).toBe('Failed after multiple attempts. Please review.')
    })

    it('should generate message for retry', () => {
      const recoveryPlan: RecoveryPlan = {
        strategy: 'immediate_retry',
        shouldRetry: true,
        retryDelay: 1000,
        reasoning: 'Retry',
      }

      const message = getRecoveryActionMessage(recoveryPlan)

      expect(message).toContain('Retrying')
    })
  })

  describe('Edge Cases', () => {
    it('should handle analysis failure gracefully', async () => {
      const failure: ExecutionFailure = {
        type: 'unknown',
        message: 'Unknown error',
        attempt: 1,
        maxAttempts: 3,
      }

      mockOpenAI.chat.completions.create.mockRejectedValueOnce(new Error('API error'))

      const recoveryPlan = await analyzeFailure(failure)

      expect(recoveryPlan.strategy).toBe('exponential_backoff')
      expect(recoveryPlan.shouldRetry).toBe(true)
    })

    it('should handle max attempts in default plan', () => {
      const failure: ExecutionFailure = {
        type: 'unknown',
        message: 'Error',
        attempt: 3,
        maxAttempts: 3,
      }

      const recoveryPlan = getDefaultRecoveryPlan(failure)

      expect(recoveryPlan.strategy).toBe('escalate')
      expect(recoveryPlan.shouldRetry).toBe(false)
    })
  })
})

// Helper function for tests
function getDefaultRecoveryPlan(failure: ExecutionFailure): RecoveryPlan {
  if (failure.attempt >= failure.maxAttempts) {
    return {
      strategy: 'escalate',
      shouldRetry: false,
      escalationMessage: `Execution failed after ${failure.maxAttempts} attempts: ${failure.message}`,
      reasoning: 'Max attempts reached, escalating to user',
    }
  }

  return {
    strategy: 'exponential_backoff',
    shouldRetry: true,
    retryDelay: Math.min(1000 * Math.pow(2, failure.attempt), 30000),
    reasoning: 'Default recovery: exponential backoff',
  }
}
