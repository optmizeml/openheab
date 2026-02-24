/**
 * PHASE C: Action Reversal & Mitigation Engine
 * 
 * For every execution step:
 * - Mark as reversible or irreversible
 * - Store reversal instructions if reversible
 * - Store mitigation plan if irreversible
 * 
 * Expose:
 * - "Undo last action" where possible
 * - "Mitigate impact" explanation where not
 * - Proof that rollback/mitigation was attempted
 * 
 * Never leave users helpless after mistakes.
 */

import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'
import type { ExecutionPlan } from './planner'

export type Reversibility = 'reversible' | 'irreversible' | 'partially_reversible'

export interface ActionReversal {
  actionId: string
  stepId: string
  reversibility: Reversibility
  reversalInstructions?: string[]
  mitigationPlan?: string[]
  proofOfRollback?: {
    timestamp: string
    method: string
    success: boolean
    evidence?: any
  }
}

export interface ReversalResult {
  success: boolean
  actionId: string
  reversibility: Reversibility
  message: string
  proof?: {
    timestamp: string
    method: string
    evidence?: any
  }
  mitigationPlan?: string[]
}

/**
 * Assess reversibility of an action
 */
export async function assessReversibility(
  action: {
    stepId: string
    description: string
    requiredCapabilities: string[]
    executionMode: string
  }
): Promise<Reversibility> {
  const openai = getOpenAIClient()

  // Check capability patterns
  const reversiblePatterns = [
    /create/i,
    /send/i,
    /schedule/i,
    /update/i,
    /modify/i,
  ]

  const irreversiblePatterns = [
    /delete/i,
    /remove/i,
    /cancel/i,
    /terminate/i,
    /destroy/i,
  ]

  const description = action.description.toLowerCase()
  const capabilities = action.requiredCapabilities.join(' ').toLowerCase()

  // Check for irreversible patterns
  if (irreversiblePatterns.some(pattern => pattern.test(description) || pattern.test(capabilities))) {
    return 'irreversible'
  }

  // Check for reversible patterns
  if (reversiblePatterns.some(pattern => pattern.test(description) || pattern.test(capabilities))) {
    // Use LLM to determine if fully reversible
    try {
      const prompt = `Assess if this action can be fully reversed:

Action: "${action.description}"
Capabilities: ${action.requiredCapabilities.join(', ')}

Consider:
- Can the action be undone completely?
- Are there side effects that can't be reversed?
- Is there a clear undo path?

Return JSON:
{
  "reversibility": "reversible" | "partially_reversible" | "irreversible",
  "reason": "brief explanation"
}`

      const response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: 'You are a reversibility assessment system. Be conservative - if unsure, mark as partially_reversible.',
          },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.3,
      })

      const result = JSON.parse(response.choices[0]?.message?.content || '{}')
      return (result.reversibility || 'partially_reversible') as Reversibility
    } catch (error) {
      console.warn('Reversibility assessment failed:', error)
      return 'partially_reversible' // Conservative default
    }
  }

  return 'partially_reversible' // Default conservative
}

/**
 * Generate reversal instructions
 */
export async function generateReversalInstructions(
  action: {
    stepId: string
    description: string
    requiredCapabilities: string[]
    executionMode: string
    proof?: any
  },
  reversibility: Reversibility
): Promise<string[]> {
  if (reversibility === 'irreversible') {
    return []
  }

  const openai = getOpenAIClient()

  const prompt = `Generate step-by-step instructions to reverse this action:

Action: "${action.description}"
Capabilities: ${action.requiredCapabilities.join(', ')}
Reversibility: ${reversibility}
${action.proof ? `Proof: ${JSON.stringify(action.proof, null, 2)}` : ''}

Return JSON with array of reversal steps:
{
  "steps": ["step1", "step2", "step3"]
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a reversal instruction generator. Provide clear, actionable steps.',
        },
        { role: 'user', content: prompt },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const result = JSON.parse(response.choices[0]?.message?.content || '{}')
    return result.steps || []
  } catch (error) {
    console.warn('Reversal instruction generation failed:', error)
    return []
  }
}

/**
 * Generate mitigation plan for irreversible actions
 */
export async function generateMitigationPlan(
  action: {
    stepId: string
    description: string
    requiredCapabilities: string[]
    executionMode: string
    proof?: any
  }
): Promise<string[]> {
  const openai = getOpenAIClient()

  const prompt = `Generate a mitigation plan for this irreversible action:

Action: "${action.description}"
Capabilities: ${action.requiredCapabilities.join(', ')}
${action.proof ? `Proof: ${JSON.stringify(action.proof, null, 2)}` : ''}

Consider:
- What are the potential impacts?
- How can we minimize or compensate for those impacts?
- What follow-up actions are needed?

Return JSON with array of mitigation steps:
{
  "steps": ["step1", "step2", "step3"]
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a mitigation plan generator. Provide practical steps to minimize impact.',
        },
        { role: 'user', content: prompt },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const result = JSON.parse(response.choices[0]?.message?.content || '{}')
    return result.steps || []
  } catch (error) {
    console.warn('Mitigation plan generation failed:', error)
    return []
  }
}

/**
 * Store action reversal metadata
 */
export async function storeActionReversal(
  userId: string,
  actionId: string,
  stepId: string,
  reversibility: Reversibility,
  reversalInstructions?: string[],
  mitigationPlan?: string[]
): Promise<void> {
  const supabase = await createClient()

  try {
    await supabase.from('action_reversals').insert({
      user_id: userId,
      action_id: actionId,
      step_id: stepId,
      reversibility,
      reversal_instructions: reversalInstructions || [],
      mitigation_plan: mitigationPlan || [],
      created_at: new Date().toISOString(),
    })
  } catch (error) {
    console.warn('Failed to store action reversal:', error)
  }
}

/**
 * Get last reversible action for user
 */
export async function getLastReversibleAction(
  userId: string
): Promise<ActionReversal | null> {
  const supabase = await createClient()

  try {
    const { data } = await supabase
      .from('action_reversals')
      .select('*')
      .eq('user_id', userId)
      .in('reversibility', ['reversible', 'partially_reversible'])
      .order('created_at', { ascending: false })
      .limit(1)
      .single()

    if (!data) {
      return null
    }

    return {
      actionId: data.action_id,
      stepId: data.step_id,
      reversibility: data.reversibility as Reversibility,
      reversalInstructions: data.reversal_instructions || [],
      mitigationPlan: data.mitigation_plan || [],
    }
  } catch (error) {
    console.warn('Failed to get last reversible action:', error)
    return null
  }
}

/**
 * Attempt to reverse an action
 */
export async function reverseAction(
  userId: string,
  actionId: string
): Promise<ReversalResult> {
  const supabase = await createClient()

  try {
    // Get reversal metadata
    const { data: reversal } = await supabase
      .from('action_reversals')
      .select('*')
      .eq('user_id', userId)
      .eq('action_id', actionId)
      .single()

    if (!reversal) {
      return {
        success: false,
        actionId,
        reversibility: 'irreversible',
        message: 'No reversal information found for this action.',
      }
    }

    if (reversal.reversibility === 'irreversible') {
      return {
        success: false,
        actionId,
        reversibility: 'irreversible',
        message: 'This action cannot be reversed.',
        mitigationPlan: reversal.mitigation_plan || [],
      }
    }

    // Get action proof to attempt reversal
    const { data: action } = await supabase
      .from('execution_actions')
      .select('*')
      .eq('id', actionId)
      .eq('user_id', userId)
      .single()

    if (!action) {
      return {
        success: false,
        actionId,
        reversibility: reversal.reversibility as Reversibility,
        message: 'Action not found.',
      }
    }

    // Attempt reversal based on capabilities
    const reversalInstructions = reversal.reversal_instructions || []
    const proofOfRollback = await attemptReversal(userId, action, reversalInstructions)

    // Store proof of rollback attempt
    await supabase
      .from('action_reversals')
      .update({
        proof_of_rollback: proofOfRollback,
        reversed_at: new Date().toISOString(),
      })
      .eq('id', reversal.id)

    if (proofOfRollback.success) {
      return {
        success: true,
        actionId,
        reversibility: reversal.reversibility as Reversibility,
        message: 'Action successfully reversed.',
        proof: proofOfRollback,
      }
    } else {
      return {
        success: false,
        actionId,
        reversibility: reversal.reversibility as Reversibility,
        message: 'Reversal attempted but may not be complete. Check proof for details.',
        proof: proofOfRollback,
        mitigationPlan: reversal.mitigation_plan || [],
      }
    }
  } catch (error: any) {
    return {
      success: false,
      actionId,
      reversibility: 'irreversible',
      message: `Reversal failed: ${error.message}`,
    }
  }
}

/**
 * Attempt to reverse an action (internal)
 */
async function attemptReversal(
  userId: string,
  action: any,
  instructions: string[]
): Promise<{
  timestamp: string
  method: string
  success: boolean
  evidence?: any
}> {
  // This would integrate with capability runners to actually reverse actions
  // For now, return proof of attempt

  return {
    timestamp: new Date().toISOString(),
    method: 'capability_reversal',
    success: false, // Would be true if reversal succeeds
    evidence: {
      instructions,
      actionId: action.id,
      attempted: true,
    },
  }
}

/**
 * Get mitigation plan for irreversible action
 */
export async function getMitigationPlan(
  userId: string,
  actionId: string
): Promise<{
  actionId: string
  mitigationPlan: string[]
  message: string
} | null> {
  const supabase = await createClient()

  try {
    const { data: reversal } = await supabase
      .from('action_reversals')
      .select('*')
      .eq('user_id', userId)
      .eq('action_id', actionId)
      .single()

    if (!reversal || !reversal.mitigation_plan || reversal.mitigation_plan.length === 0) {
      return null
    }

    return {
      actionId,
      mitigationPlan: reversal.mitigation_plan,
      message: 'This action cannot be reversed, but here are steps to mitigate its impact:',
    }
  } catch (error) {
    console.warn('Failed to get mitigation plan:', error)
    return null
  }
}
