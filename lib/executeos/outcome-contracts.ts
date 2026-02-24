/**
 * Outcome Contracts
 * 
 * For every user request, define what "done" looks like.
 * 
 * Every task ends with a measurable outcome.
 * The system always defines "done".
 */

import { RouterOutput } from './router'
import { CapabilityResolution } from './capability-resolution'
import { getOpenAIClient } from '@/lib/openai'

export type CompletionMethod = 
  | 'self_verifiable'      // Chat output (THINK)
  | 'system_verifiable'   // API/logs (EXECUTE)
  | 'user_verifiable'      // Requires user confirmation
  | 'third_party_verifiable' // Webhook/receipt

export interface OutcomeContract {
  outcomeGoal: string // What success looks like
  acceptanceCriteria: string[] // 3-7 checkboxes
  artifacts: Artifact[] // What will be produced
  completionMethod: CompletionMethod
  estimatedCompletion?: string // "immediate" | "X minutes" | "after approval"
  proofRequirements?: string[] // What proof will be provided
  // PHASE 2: Constraints
  constraints?: {
    budget?: {
      max?: number // Maximum cost in credits/dollars
      currency?: string
    }
    time?: {
      max?: number // Maximum time in minutes
      deadline?: string // ISO timestamp
    }
    risk?: {
      level?: 'low' | 'medium' | 'high'
      allowedActions?: string[] // What actions are allowed
      blockedActions?: string[] // What actions are blocked
    }
  }
  // PHASE 2: Fallback ladder
  fallbackLadder?: {
    primary: string // Primary method (native/browser/assisted/delegated/cognitive)
    fallbacks: Array<{
      method: string
      condition: string // When to use this fallback
      instructions?: string // What to do if this fallback is needed
    }>
  }
}

export interface Artifact {
  type: 'script' | 'doc' | 'email_draft' | 'payload' | 'plan' | 'checklist' | 'instructions' | 'other'
  name: string
  description: string
  format?: 'text' | 'json' | 'markdown' | 'html' | 'csv'
  content?: string // For self_verifiable
  location?: string // For system_verifiable
}

/**
 * Generate outcome contract for any task
 */
export async function generateOutcomeContract(
  intentText: string,
  routerOutput: RouterOutput,
  capabilityResolution: CapabilityResolution,
  userId?: string
): Promise<OutcomeContract> {
  const openai = getOpenAIClient()

  // Determine completion method based on capability method
  let completionMethod: CompletionMethod = 'self_verifiable'
  if (capabilityResolution.method === 'native') {
    completionMethod = 'system_verifiable'
  } else if (capabilityResolution.method === 'assisted') {
    completionMethod = 'user_verifiable'
  } else if (capabilityResolution.method === 'delegated') {
    completionMethod = 'third_party_verifiable'
  } else {
    completionMethod = 'self_verifiable'
  }

  // PHASE 2: Determine constraints from router output and capability resolution
  const riskLevel = (routerOutput as any).riskLevel || 'low'
  const constraints = {
    risk: {
      level: riskLevel as 'low' | 'medium' | 'high',
      allowedActions: (capabilityResolution as any).allowedActions || [],
      blockedActions: (capabilityResolution as any).blockedActions || [],
    },
    time: {
      max: (capabilityResolution as any).estimatedDuration ? Math.ceil((capabilityResolution as any).estimatedDuration / 60) : undefined, // Convert seconds to minutes
    },
    budget: (capabilityResolution as any).estimatedCost ? {
      max: (capabilityResolution as any).estimatedCost,
      currency: 'credits',
    } : undefined,
  }

  // PHASE 2: Determine fallback ladder
  const fallbackLadder = {
    primary: capabilityResolution.method,
    fallbacks: [
      ...(capabilityResolution.method !== 'browser' ? [{
        method: 'browser',
        condition: 'If native API fails or is unavailable',
        instructions: 'Use browser automation to complete the task',
      }] : []),
      ...(capabilityResolution.method !== 'assisted' ? [{
        method: 'assisted',
        condition: 'If browser automation fails or is not possible',
        instructions: 'Provide step-by-step instructions for manual completion',
      }] : []),
      ...(capabilityResolution.method !== 'delegated' ? [{
        method: 'delegated',
        condition: 'If manual completion is not feasible',
        instructions: 'Provide webhook/API spec for external tool integration',
      }] : []),
      {
        method: 'cognitive',
        condition: 'If all other methods fail',
        instructions: 'Provide cognitive output and guidance',
      },
    ],
  }

  // Generate contract using LLM
  const prompt = `Generate an outcome contract for this task.

Task: "${intentText}"
Mode: ${routerOutput.mode}
Capability Method: ${capabilityResolution.method}
Completion Method: ${completionMethod}
Risk Level: ${riskLevel}

An outcome contract defines what "done" looks like:
1. outcome_goal: What success looks like (1-2 sentences)
2. acceptance_criteria: 3-7 specific checkboxes that prove completion
3. artifacts: What will be produced (scripts, docs, drafts, payloads, plans, checklists, instructions)
4. completion_method: ${completionMethod}
5. estimated_completion: When this will be done
6. proof_requirements: What proof will be provided

Rules:
- THINK mode: outcome contract exists, completion is "self_verifiable", artifacts are content outputs
- PREPARE mode: outcome contract includes artifacts (plans, checklists) and completion is "self_verifiable"
- EXECUTE mode: outcome contract includes verifiable events + receipts, completion is "system_verifiable" or "user_verifiable"

Return JSON:
{
  "outcomeGoal": "Clear description of what success looks like",
  "acceptanceCriteria": [
    "Criterion 1",
    "Criterion 2",
    "Criterion 3"
  ],
  "artifacts": [
    {
      "type": "script",
      "name": "Sales Script",
      "description": "Complete sales script ready to use",
      "format": "text"
    }
  ],
  "completionMethod": "${completionMethod}",
  "estimatedCompletion": "immediate" | "X minutes" | "after approval",
  "proofRequirements": [
    "Proof item 1",
    "Proof item 2"
  ]
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a precise outcome contract generator. Always return valid JSON.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const content = response.choices[0]?.message?.content
    if (!content) {
      return createDefaultContract(intentText, completionMethod)
    }

    const parsed = JSON.parse(content)

    return {
      outcomeGoal: parsed.outcomeGoal || `Complete: ${intentText}`,
      acceptanceCriteria: Array.isArray(parsed.acceptanceCriteria) 
        ? parsed.acceptanceCriteria 
        : createDefaultAcceptanceCriteria(intentText),
      artifacts: Array.isArray(parsed.artifacts)
        ? parsed.artifacts
        : createDefaultArtifacts(intentText, routerOutput.mode),
      completionMethod,
      estimatedCompletion: parsed.estimatedCompletion || 'immediate',
      proofRequirements: Array.isArray(parsed.proofRequirements)
        ? parsed.proofRequirements
        : createDefaultProofRequirements(completionMethod),
    }
  } catch (error) {
    console.warn('Failed to generate outcome contract:', error)
    const defaultContract = createDefaultContract(intentText, completionMethod)
    // PHASE 2: Add constraints and fallback ladder even to default contract
    return {
      ...defaultContract,
      constraints,
      fallbackLadder,
    }
  }
}

function createDefaultContract(
  intentText: string,
  completionMethod: CompletionMethod
): OutcomeContract {
  return {
    outcomeGoal: `Complete: ${intentText}`,
    acceptanceCriteria: createDefaultAcceptanceCriteria(intentText),
    artifacts: createDefaultArtifacts(intentText, 'THINK'),
    completionMethod,
    estimatedCompletion: 'immediate',
    proofRequirements: createDefaultProofRequirements(completionMethod),
  }
}

function createDefaultAcceptanceCriteria(intentText: string): string[] {
  return [
    `Task "${intentText}" is understood`,
    'Appropriate response is generated',
    'User has clear next steps',
  ]
}

function createDefaultArtifacts(
  intentText: string,
  mode: string
): Artifact[] {
  if (mode === 'THINK') {
    return [{
      type: 'script',
      name: 'Generated Content',
      description: `Content for: ${intentText}`,
      format: 'text',
    }]
  } else if (mode === 'PREPARE') {
    return [{
      type: 'plan',
      name: 'Execution Plan',
      description: `Plan for: ${intentText}`,
      format: 'markdown',
    }]
  } else {
    return [{
      type: 'other',
      name: 'Task Output',
      description: `Output for: ${intentText}`,
      format: 'text',
    }]
  }
}

function createDefaultProofRequirements(completionMethod: CompletionMethod): string[] {
  switch (completionMethod) {
    case 'self_verifiable':
      return ['Generated content visible in chat']
    case 'system_verifiable':
      return ['Execution events logged', 'Receipts generated']
    case 'user_verifiable':
      return ['User confirmation received', 'Action completed']
    case 'third_party_verifiable':
      return ['Instructions provided', 'Payload generated']
    default:
      return ['Task completed']
  }
}

/**
 * Store outcome contract with conversation turn
 */
export async function storeOutcomeContract(
  runId: string,
  contract: OutcomeContract,
  supabase: any
): Promise<void> {
  try {
    const { data: run } = await supabase
      .from('execution_runs')
      .select('metadata')
      .eq('id', runId)
      .single()

    const metadata = run?.metadata || {}
    metadata.outcomeContract = {
      ...contract,
      timestamp: new Date().toISOString(),
    }

    await supabase
      .from('execution_runs')
      .update({ metadata })
      .eq('id', runId)
  } catch (error) {
    console.warn('Failed to store outcome contract:', error)
  }
}

/**
 * Check if outcome contract is satisfied
 */
export function isOutcomeContractSatisfied(contract: OutcomeContract): {
  satisfied: boolean
  completedCriteria: string[]
  remainingCriteria: string[]
} {
  // For now, this is a placeholder
  // In production, this would check actual completion state
  return {
    satisfied: false,
    completedCriteria: [],
    remainingCriteria: contract.acceptanceCriteria,
  }
}
