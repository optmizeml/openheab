/**
 * Execution Checkpointing
 * 
 * PHASE 2: Persist step state after each action for deterministic resume
 */

import { createClient } from '@/lib/supabase/server'
import type { PlanStepCanonical } from './types/canonical'

export interface ExecutionCheckpoint {
  runId: string
  goalId: string
  stepId: string
  stepState: 'pending' | 'in_progress' | 'completed' | 'failed' | 'paused' | 'assisted' | 'delegated'
  stepResult?: any
  proofAnchors?: Array<{
    type: string
    value: string
    timestamp: string
    description: string
  }>
  error?: string
  retryCount?: number
  lastAttemptAt?: string
  checkpointedAt: string
}

/**
 * Save checkpoint after step execution
 */
export async function saveCheckpoint(
  runId: string,
  goalId: string,
  stepId: string,
  stepState: ExecutionCheckpoint['stepState'],
  stepResult?: any,
  proofAnchors?: ExecutionCheckpoint['proofAnchors'],
  error?: string,
  retryCount?: number
): Promise<void> {
  const supabase = await createClient()
  
  const checkpoint: ExecutionCheckpoint = {
    runId,
    goalId,
    stepId,
    stepState,
    stepResult,
    proofAnchors,
    error,
    retryCount,
    lastAttemptAt: new Date().toISOString(),
    checkpointedAt: new Date().toISOString(),
  }
  
  // Store in run metadata
  const { data: run } = await supabase
    .from('execution_runs')
    .select('metadata')
    .eq('id', runId)
    .single()
  
  const metadata = run?.metadata || {}
  const checkpoints = metadata.checkpoints || {}
  checkpoints[stepId] = checkpoint
  
  await supabase
    .from('execution_runs')
    .update({
      metadata: {
        ...metadata,
        checkpoints,
      },
    })
    .eq('id', runId)
}

/**
 * Get checkpoint for step
 */
export async function getCheckpoint(
  runId: string,
  stepId: string
): Promise<ExecutionCheckpoint | null> {
  const supabase = await createClient()
  
  const { data: run } = await supabase
    .from('execution_runs')
    .select('metadata')
    .eq('id', runId)
    .single()
  
  if (!run?.metadata?.checkpoints) {
    return null
  }
  
  return run.metadata.checkpoints[stepId] || null
}

/**
 * Get all checkpoints for a run
 */
export async function getAllCheckpoints(
  runId: string
): Promise<Record<string, ExecutionCheckpoint>> {
  const supabase = await createClient()
  
  const { data: run } = await supabase
    .from('execution_runs')
    .select('metadata')
    .eq('id', runId)
    .single()
  
  return run?.metadata?.checkpoints || {}
}

/**
 * Resume execution from checkpoint
 * Returns the step state and result if checkpoint exists
 */
export async function resumeFromCheckpoint(
  runId: string,
  stepId: string
): Promise<{
  canResume: boolean
  stepState?: ExecutionCheckpoint['stepState']
  stepResult?: any
  proofAnchors?: ExecutionCheckpoint['proofAnchors']
  error?: string
  retryCount?: number
}> {
  const checkpoint = await getCheckpoint(runId, stepId)
  
  if (!checkpoint) {
    return { canResume: false }
  }
  
  // If step was completed, we can skip it
  if (checkpoint.stepState === 'completed') {
    return {
      canResume: true,
      stepState: 'completed',
      stepResult: checkpoint.stepResult,
      proofAnchors: checkpoint.proofAnchors,
    }
  }
  
  // If step failed but is retryable, we can resume
  if (checkpoint.stepState === 'failed' && checkpoint.retryCount !== undefined) {
    return {
      canResume: true,
      stepState: 'failed',
      error: checkpoint.error,
      retryCount: checkpoint.retryCount,
    }
  }
  
  // If step is paused, we can resume
  if (checkpoint.stepState === 'paused') {
    return {
      canResume: true,
      stepState: 'paused',
    }
  }
  
  // Otherwise, cannot resume (must start fresh)
  return { canResume: false }
}
