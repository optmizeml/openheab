/**
 * PHASE 4: Browser Anti-Loop + Idempotency
 * 
 * If a run repeats the same step 3 times:
 * - Pause
 * - Show "I keep hitting the same wall—here's the quickest manual step"
 * - Offer "retry" after user confirmation
 */

import { createClient } from '@/lib/supabase/server'

export interface StepRepetition {
  stepId: string
  stepName: string
  action: string
  url: string
  count: number
  firstAttempt: string
  lastAttempt: string
  proofAnchors: Array<{
    type: string
    value: string
    timestamp: string
  }>
}

export interface AntiLoopResult {
  isLooping: boolean
  repetition?: StepRepetition
  manualStep?: {
    description: string
    instructions: string[]
    estimatedTime: string
  }
  shouldPause: boolean
}

const MAX_REPETITIONS = 3
const REPETITION_WINDOW_MS = 60000 // 1 minute

/**
 * Check if a step is repeating (anti-loop detection)
 */
export async function checkStepRepetition(
  runId: string,
  stepId: string,
  stepName: string,
  action: string,
  url: string,
  userId?: string
): Promise<AntiLoopResult> {
  if (!userId) {
    return { isLooping: false, shouldPause: false }
  }
  
  const supabase = await createClient()
  
  // Get recent step executions for this step
  const { data: recentSteps } = await supabase
    .from('execution_events')
    .select('*')
    .eq('run_id', runId)
    .eq('step_id', stepId)
    .order('created_at', { ascending: false })
    .limit(MAX_REPETITIONS)
  
  if (!recentSteps || recentSteps.length < MAX_REPETITIONS) {
    return { isLooping: false, shouldPause: false }
  }
  
  // Check if all recent steps are within the repetition window
  const now = Date.now()
  const firstAttempt = new Date(recentSteps[recentSteps.length - 1].created_at).getTime()
  const timeWindow = now - firstAttempt
  
  if (timeWindow > REPETITION_WINDOW_MS) {
    // Not a loop - steps are spread out
    return { isLooping: false, shouldPause: false }
  }
  
  // Check if all steps have the same action and URL
  const allSame = recentSteps.every(step => {
    const stepData = step.data as any
    return stepData?.action === action && stepData?.url === url
  })
  
  if (!allSame) {
    return { isLooping: false, shouldPause: false }
  }
  
  // This is a loop - generate manual step
  const repetition: StepRepetition = {
    stepId,
    stepName,
    action,
    url,
    count: recentSteps.length,
    firstAttempt: recentSteps[recentSteps.length - 1].created_at,
    lastAttempt: recentSteps[0].created_at,
    proofAnchors: recentSteps.map(step => ({
      type: 'execution_event',
      value: step.id,
      timestamp: step.created_at,
    })),
  }
  
  const manualStep = generateManualStep(stepName, action, url)
  
  return {
    isLooping: true,
    repetition,
    manualStep,
    shouldPause: true,
  }
}

/**
 * Generate manual step instructions
 */
function generateManualStep(
  stepName: string,
  action: string,
  url: string
): AntiLoopResult['manualStep'] {
  // Determine manual step based on action type
  let description = `Complete ${stepName} manually`
  let instructions: string[] = []
  let estimatedTime = '1-2 minutes'
  
  if (action.includes('fill') || action.includes('form')) {
    description = `Fill the form on ${url}`
    instructions = [
      `1. Open ${url}`,
      `2. Fill in the required fields`,
      `3. Submit the form`,
      `4. Click "Confirm done" when complete`,
    ]
  } else if (action.includes('click')) {
    description = `Click the element on ${url}`
    instructions = [
      `1. Open ${url}`,
      `2. Find and click the target element`,
      `3. Click "Confirm done" when complete`,
    ]
  } else if (action.includes('submit')) {
    description = `Submit the form on ${url}`
    instructions = [
      `1. Open ${url}`,
      `2. Review the form`,
      `3. Submit the form`,
      `4. Click "Confirm done" when complete`,
    ]
  } else {
    description = `Complete ${stepName} on ${url}`
    instructions = [
      `1. Open ${url}`,
      `2. Complete the required action`,
      `3. Click "Confirm done" when complete`,
    ]
  }
  
  return {
    description,
    instructions,
    estimatedTime,
  }
}

/**
 * Record step execution for anti-loop tracking
 */
export async function recordStepExecution(
  runId: string,
  stepId: string,
  stepName: string,
  action: string,
  url: string,
  proofAnchors: Array<{ type: string; value: string; timestamp: string }>,
  userId?: string
): Promise<void> {
  if (!userId) return
  
  const supabase = await createClient()
  
  // Store execution event
  await supabase.from('execution_events').insert({
    run_id: runId,
    step_id: stepId,
    event_type: 'step_execution',
    data: {
      stepName,
      action,
      url,
      proofAnchors,
    },
    created_at: new Date().toISOString(),
  })
}
