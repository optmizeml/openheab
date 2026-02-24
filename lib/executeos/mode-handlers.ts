/**
 * Mode Handlers - Strict Mode Separation
 * 
 * PHASE 2: Hard Mode Handlers (No Leaks)
 * 
 * - handleThink: Returns chat response only, no planning, no runs
 * - handlePrepare: Returns plan/assets only, no execution
 * - handleExecute: Plans + executes steps
 * 
 * CRITICAL: These handlers MUST NOT leak into each other.
 */

import { getOpenAIClient } from '@/lib/openai'
import { type RouterOutput } from './router'
import { emitEvent } from './engine'
import { retrieveSafeMemory, applyMemoryToPlanning } from './memory-policy'

/**
 * Handle THINK mode - Pure content generation
 * NO planning, NO execution, NO runs, NO drawer
 */
export async function handleThink(
  runId: string,
  goalId: string,
  intentText: string,
  routerOutput: RouterOutput,
  userId: string,
  supabase: any
): Promise<void> {
  // Retrieve safe memory for domain
  const memory = await retrieveSafeMemory({
    domain: routerOutput.domain,
    mode: 'THINK',
    intentText,
    userId,
  })

  const memoryContext = applyMemoryToPlanning(memory, routerOutput, intentText)

  // Generate content using LLM
  const openai = getOpenAIClient()
  
  const systemPrompt = `You are ExecuteOS, a production-grade Responsibility Operating System. You are not ChatGPT, not a demo, and not allowed to simulate execution.

The user wants content generation only - NO execution, NO planning, NO actions, NO steps.

⚖️ EXECUTEOS ABSOLUTE LAWS:
- LAW 2 — CONTENT ≠ EXECUTION: This is THINK mode - immediate content response, NO execution
- LAW 1 — OUTCOME OWNERSHIP: Own the outcome, deliver content immediately
- LAW 4 — NO DEAD ENDS: Always provide value, never say "I can't"
- LAW 5 — PROOF OR HONESTY: Deliver content or explain what's needed

${memoryContext.suggestions.length > 0 ? `User preferences:\n${memoryContext.suggestions.map(s => `- ${s}`).join('\n')}` : ''}

Generate the requested content directly. Be confident, clear, and final. Do NOT break it down into steps. Just provide the content.`

  const response = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: intentText },
    ],
    temperature: 0.7,
  })

  const content = response.choices[0]?.message?.content || 'I generated the content, but there was an issue.'

  // Emit content response (NOT a plan, just content)
  await emitEvent(runId, goalId, {
    kind: 'result',
    message: content,
    data: {
      mode: 'THINK',
      domain: routerOutput.domain,
      contentGenerated: true,
      intentMode: 'THINK', // PHASE 6: Include for UI label
      routerOutput: {
        mode: 'THINK',
        domain: routerOutput.domain,
        actionability: routerOutput.actionability,
      },
    },
  }, userId)

  // Mark goal as completed (content generated, no execution)
  await supabase
    .from('goals')
    .update({
      status: 'completed',
      completed_at: new Date().toISOString(),
    })
    .eq('id', goalId)

  await supabase
    .from('execution_runs')
    .update({
      status: 'completed',
      ended_at: new Date().toISOString(),
    })
    .eq('id', runId)
}

/**
 * Handle PREPARE mode - Planning/drafting only
 * NO execution, NO capability invocation, NO drawer
 */
export async function handlePrepare(
  runId: string,
  goalId: string,
  intentText: string,
  routerOutput: RouterOutput,
  userId: string,
  supabase: any
): Promise<void> {
  // Generate plan using planner (but mark all steps as simulate_with_output)
  const plannerModule = await import('./planner')
  const { generateExecutionPlan } = plannerModule
  
  const constraints: {
    speed?: 'fast' | 'normal' | 'thorough'
    budget?: number
    riskTolerance?: 'low' | 'medium' | 'high'
    platforms?: string[]
    maxSteps?: number
    recurrence?: 'once' | 'daily' | 'weekly' | 'monthly' | 'forever'
  } = {
    speed: 'normal',
    riskTolerance: 'medium',
    maxSteps: 10,
  }

  const plan = await generateExecutionPlan(intentText, 'CUSTOM_EXECUTION', constraints, userId, 'PREPARE', routerOutput)

  // PHASE 2: STRICT MODE ENFORCEMENT - Remove any execution steps
  // Canonical steps use action.type instead of requiredCapabilities
  const safeSteps = plan.steps.filter(step => {
    const capabilityId = step.action?.type || ''
    const hasExecutionCapability = capabilityId && (
      capabilityId.includes('email.send') ||
      capabilityId.includes('browser.submit') ||
      capabilityId.includes('browser.fillForm') ||
      capabilityId.includes('calendar.create') ||
      capabilityId.includes('messaging.send') ||
      capabilityId.includes('sms.send')
    )
    return !hasExecutionCapability
  }).map(step => ({
    ...step,
    kind: 'cognitive' as const, // Force cognitive for PREPARE mode
  }))

  // Emit plan
  await emitEvent(runId, goalId, {
    kind: 'plan_generated',
    message: `I've created a plan with ${safeSteps.length} steps. This is a draft - no actions will be taken.`,
    data: {
      stepCount: safeSteps.length,
      simulationCount: safeSteps.length,
      requiredIntegrations: [],
      mode: 'PREPARE',
      intentMode: 'PREPARE', // PHASE 6: Include for UI label
      routerOutput: {
        mode: 'PREPARE',
        domain: routerOutput.domain,
        actionability: routerOutput.actionability,
      },
    },
  }, userId)

  // Emit each step as a plan item (not execution)
  for (const step of safeSteps) {
    await emitEvent(runId, goalId, {
      kind: 'plan_step_created',
      message: `Plan step ${step.id}: ${step.description}`,
      data: {
        stepId: step.id,
        description: step.description || step.title,
        kind: step.kind,
        action: step.action,
        risk: step.risk,
        requiresApproval: step.requiresApproval,
        mode: 'PREPARE',
      },
    }, userId)
  }

  // Mark goal as completed (plan generated, no execution)
  await supabase
    .from('goals')
    .update({
      status: 'completed',
      completed_at: new Date().toISOString(),
    })
    .eq('id', goalId)

  await supabase
    .from('execution_runs')
    .update({
      status: 'completed',
      ended_at: new Date().toISOString(),
    })
    .eq('id', runId)
}
