/**
 * PHASE H: Real-World Chaos Hardening
 * 
 * Handle:
 * - Mid-execution cancellations
 * - Network failures
 * - OAuth expiration mid-task
 * - Model timeouts
 * - Partial data
 * - User rage clicking STOP ALL
 * 
 * System must:
 * - Recover gracefully
 * - Explain calmly
 * - Never duplicate actions
 * - Never corrupt state
 */

import { createClient } from '@/lib/supabase/server'
import { checkDuplicateAction, getExecutionState, updateExecutionState, saveStateSnapshot, canSafelyStopStep } from './chaos-hardening-helpers'

// Re-export helpers
export { checkDuplicateAction, getExecutionState, updateExecutionState, saveStateSnapshot, canSafelyStopStep }
import { getOpenAIClient } from '@/lib/openai'

export type ChaosEvent = 
  | 'cancellation'
  | 'network_failure'
  | 'oauth_expiration'
  | 'model_timeout'
  | 'partial_data'
  | 'user_stop_all'
  | 'unknown_error'

export interface ChaosRecovery {
  event: ChaosEvent
  executionId: string
  stepId?: string
  recovered: boolean
  state: 'paused' | 'rolled_back' | 'completed' | 'failed'
  message: string
  nextSteps?: string[]
  proof?: any
}

export interface ExecutionState {
  executionId: string
  userId: string
  status: 'running' | 'paused' | 'completed' | 'failed' | 'cancelled'
  currentStep?: string
  completedSteps: string[]
  failedSteps: string[]
  stateSnapshot?: any
  createdAt: string
  updatedAt: string
}

/**
 * Unified chaos event handler
 * Routes different error types to appropriate handlers
 */
export async function handleChaosEvent(
  userId: string,
  executionId: string,
  stepId: string | undefined,
  error: Error | any
): Promise<ChaosRecovery> {
  const errorMessage = error?.message || String(error) || ''
  const lowerMessage = errorMessage.toLowerCase()

  // Detect error type
  if (lowerMessage.includes('network') || lowerMessage.includes('fetch') || lowerMessage.includes('connection')) {
    return await handleNetworkFailure(userId, executionId, stepId)
  } else if (lowerMessage.includes('timeout') || lowerMessage.includes('timed out')) {
    return await handleModelTimeout(userId, executionId, stepId)
  } else if (lowerMessage.includes('oauth') || lowerMessage.includes('token') || lowerMessage.includes('expired') || lowerMessage.includes('unauthorized')) {
    return await handleOAuthExpiration(userId, executionId, stepId)
  } else if (lowerMessage.includes('cancel') || lowerMessage.includes('abort') || lowerMessage.includes('stop')) {
    return await handleCancellation(userId, executionId, stepId)
  } else {
    // Unknown error - try to handle gracefully
    return await handleUnknownError(userId, executionId, stepId, error)
  }
}

/**
 * Handle unknown errors
 */
async function handleUnknownError(
  userId: string,
  executionId: string,
  stepId: string | undefined,
  error: Error | any
): Promise<ChaosRecovery> {
  try {
    // Save state before handling
    const state = await getExecutionState(userId, executionId)
    if (state) {
      await saveStateSnapshot(userId, executionId, state)
    }

    // Pause execution
    await updateExecutionState(userId, executionId, {
      status: 'paused',
      currentStep: stepId,
    })

    return {
      event: 'unknown_error',
      executionId,
      stepId,
      recovered: true,
      state: 'paused',
      message: `An unexpected error occurred: ${error?.message || 'Unknown error'}. Execution paused. You can review and retry.`,
      nextSteps: [
        'Review the error',
        'Retry current step',
        'Cancel execution',
      ],
      proof: {
        error: error?.message,
        timestamp: new Date().toISOString(),
      },
    }
  } catch (handleError: any) {
    return {
      event: 'unknown_error',
      executionId,
      stepId,
      recovered: false,
      state: 'failed',
      message: `Failed to handle error: ${handleError.message}`,
    }
  }
}

/**
 * Handle mid-execution cancellation
 */
export async function handleCancellation(
  userId: string,
  executionId: string,
  stepId?: string
): Promise<ChaosRecovery> {
  const supabase = await createClient()

  try {
    // Get execution state
    const state = await getExecutionState(userId, executionId)
    if (!state) {
      return {
        event: 'cancellation',
        executionId,
        stepId,
        recovered: false,
        state: 'failed',
        message: 'Execution not found.',
      }
    }

    // Pause execution
    await updateExecutionState(userId, executionId, {
      status: 'paused',
      currentStep: stepId,
    })

    // Check if current step can be safely stopped
    const canStop = await canSafelyStopStep(userId, executionId, stepId)

    if (canStop) {
      return {
        event: 'cancellation',
        executionId,
        stepId,
        recovered: true,
        state: 'paused',
        message: 'Execution paused safely. You can resume or cancel.',
        nextSteps: [
          'Resume execution',
          'Cancel execution',
          'Review completed steps',
        ],
      }
    } else {
      // Step may have side effects, need to handle carefully
      return {
        event: 'cancellation',
        executionId,
        stepId,
        recovered: true,
        state: 'paused',
        message: 'Execution paused. Current step may have side effects. Review before resuming.',
        nextSteps: [
          'Review current step',
          'Complete current step safely',
          'Cancel execution',
        ],
      }
    }
  } catch (error: any) {
    return {
      event: 'cancellation',
      executionId,
      stepId,
      recovered: false,
      state: 'failed',
      message: `Cancellation handling failed: ${error.message}`,
    }
  }
}

/**
 * Handle network failure
 */
export async function handleNetworkFailure(
  userId: string,
  executionId: string,
  stepId?: string
): Promise<ChaosRecovery> {
  const supabase = await createClient()

  try {
    // Save current state
    const state = await getExecutionState(userId, executionId)
    if (!state) {
      return {
        event: 'network_failure',
        executionId,
        stepId,
        recovered: false,
        state: 'failed',
        message: 'Execution state not found.',
      }
    }

    // Save state snapshot
    await saveStateSnapshot(userId, executionId, state)

    // Mark as paused
    await updateExecutionState(userId, executionId, {
      status: 'paused',
      currentStep: stepId,
    })

    return {
      event: 'network_failure',
      executionId,
      stepId,
      recovered: true,
      state: 'paused',
      message: 'Network connection lost. Execution state saved. You can resume when connection is restored.',
      nextSteps: [
        'Check network connection',
        'Resume execution when ready',
        'Review saved state',
      ],
      proof: {
        stateSnapshot: state,
        savedAt: new Date().toISOString(),
      },
    }
  } catch (error: any) {
    return {
      event: 'network_failure',
      executionId,
      stepId,
      recovered: false,
      state: 'failed',
      message: `Network failure handling failed: ${error.message}`,
    }
  }
}

/**
 * Handle OAuth expiration
 */
export async function handleOAuthExpiration(
  userId: string,
  executionId: string,
  stepId?: string,
  integrationId?: string
): Promise<ChaosRecovery> {
  try {
    // Pause execution
    await updateExecutionState(userId, executionId, {
      status: 'paused',
      currentStep: stepId,
    })

    return {
      event: 'oauth_expiration',
      executionId,
      stepId,
      recovered: true,
      state: 'paused',
      message: `OAuth token expired for integration. Please reconnect to continue.`,
      nextSteps: [
        `Reconnect ${integrationId || 'integration'}`,
        'Resume execution after reconnection',
        'Cancel execution',
      ],
    }
  } catch (error: any) {
    return {
      event: 'oauth_expiration',
      executionId,
      stepId,
      recovered: false,
      state: 'failed',
      message: `OAuth expiration handling failed: ${error.message}`,
    }
  }
}

/**
 * Handle model timeout
 */
export async function handleModelTimeout(
  userId: string,
  executionId: string,
  stepId?: string
): Promise<ChaosRecovery> {
  try {
    // Save state
    const state = await getExecutionState(userId, executionId)
    if (state) {
      await saveStateSnapshot(userId, executionId, state)
    }

    // Pause execution
    await updateExecutionState(userId, executionId, {
      status: 'paused',
      currentStep: stepId,
    })

    return {
      event: 'model_timeout',
      executionId,
      stepId,
      recovered: true,
      state: 'paused',
      message: 'Model request timed out. Execution paused. You can retry or continue.',
      nextSteps: [
        'Retry current step',
        'Continue with next step',
        'Cancel execution',
      ],
    }
  } catch (error: any) {
    return {
      event: 'model_timeout',
      executionId,
      stepId,
      recovered: false,
      state: 'failed',
      message: `Model timeout handling failed: ${error.message}`,
    }
  }
}

/**
 * Handle user STOP ALL
 */
export async function handleStopAll(
  userId: string
): Promise<ChaosRecovery[]> {
  const supabase = await createClient()

  try {
    // PHASE 3: Cancel all scheduled jobs and prevent rescheduling
    const { cancelScheduledJobs } = await import('./scheduler')
    const cancelledJobs = await cancelScheduledJobs(userId)
    
    // Get all running executions
    const { data: executions } = await supabase
      .from('execution_states')
      .select('execution_id, current_step')
      .eq('user_id', userId)
      .eq('status', 'running')

    // Cancel all pending/active jobs in queue
    await supabase
      .from('execution_jobs')
      .update({
        status: 'cancelled',
        completed_at: new Date().toISOString(),
      })
      .eq('user_id', userId)
      .in('status', ['pending', 'active', 'retrying'])

    // Cancel all running executions
    const recoveries: ChaosRecovery[] = []

    if (executions && executions.length > 0) {
      for (const exec of executions) {
        const recovery = await handleCancellation(userId, exec.execution_id, exec.current_step)
        recoveries.push(recovery)
      }
    }

    // Pause all goals
    await supabase
      .from('goals')
      .update({
        paused_at: new Date().toISOString(),
      })
      .eq('user_id', userId)
      .is('paused_at', null)

    return recoveries
  } catch (error: any) {
    return [{
      event: 'user_stop_all',
      executionId: 'all',
      recovered: false,
      state: 'failed',
      message: `Stop all handling failed: ${error.message}`,
    }]
  }
}
