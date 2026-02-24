/**
 * Intent Decomposition & Planning Layer
 * Breaks down user intent into executable steps
 */

import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'
import { ExecutionMode } from './execution-policy'
import { type IntentMode } from './intent-gating'
import { type RouterOutput } from './router'
import { verifyPlan } from './plan-verifier'
import { retrieveSafeMemory, applyMemoryToPlanning, validateMemorySafety } from './memory-policy'
import { checkPlannerAgainstRules } from './user-constitution-prod'
import type { ExecutionPlanCanonical } from './types/canonical'
import { toCanonicalPlan } from './types/adapters'
import { getPlannerCapabilityList, PLANNER_OPEN_WORLD_INSTRUCTION } from './planner-capabilities'

export type { ExecutionMode }

export interface PlanStep {
  id: string
  description: string
  requiredCapabilities: string[] // e.g., ['email.send', 'browser.fillForm']
  executionMode: ExecutionMode
  estimatedDuration?: number // seconds
  dependencies?: string[] // step IDs that must complete first
  metadata?: Record<string, any>
  // Phase 1 enhancements
  riskLevel?: 'low' | 'medium' | 'high'
  requiredIntegrations?: string[] // e.g., ['gmail', 'calendly']
  unblockAction?: string // e.g., 'connect_gmail', 'upload_csv', 'approve_step', 'add_credentials'
}

export interface ExecutionPlan {
  steps: PlanStep[]
  estimatedTotalDuration?: number
  requiredIntegrations: string[] // e.g., ['gmail', 'calendly']
  canExecuteFully: boolean
  simulationCount: number
}

export interface ExecutionConstraints {
  speed?: 'fast' | 'normal' | 'thorough'
  budget?: number
  riskTolerance?: 'low' | 'medium' | 'high'
  platforms?: string[]
  maxSteps?: number
  recurrence?: 'once' | 'daily' | 'weekly' | 'monthly' | 'forever'
}

/**
 * Generate execution plan from intent
 */
export async function generateExecutionPlan(
  intentText: string,
  goalType: string,
  constraints: ExecutionConstraints = {},
  userId: string,
  intentMode?: IntentMode,
  routerOutput?: RouterOutput | null
): Promise<ExecutionPlanCanonical> {
  // For fixed goals, use deterministic planning
  let plan: ExecutionPlan
  if (goalType !== 'CUSTOM_EXECUTION') {
    plan = await generateFixedGoalPlan(goalType, intentText, constraints, userId)
  } else {
    // For custom goals, use LLM-based planning
    // Note: Context classification happens during responsibility creation
    plan = await generateCustomGoalPlan(intentText, constraints, userId, intentMode, routerOutput)
  }
  
  // Convert to canonical at boundary
  return toCanonicalPlan(plan)
}

/**
 * Generate plan for fixed goals (deterministic)
 * Note: executionMode will be determined by execution policy at runtime
 */
async function generateFixedGoalPlan(
  goalType: string,
  intentText: string,
  constraints: ExecutionConstraints,
  userId: string
): Promise<ExecutionPlan> {
  const steps: PlanStep[] = []

  switch (goalType) {
    case 'GET_CLIENTS':
      // AUTONOMOUS REVENUE ENGINE: Outcome-focused plan
      steps.push(
        {
          id: '1',
          description: 'Understand your business and ideal clients',
          requiredCapabilities: ['data.parse'],
          executionMode: 'execute',
          riskLevel: 'low',
          requiredIntegrations: [],
        },
        {
          id: '2',
          description: 'Select acquisition strategy',
          requiredCapabilities: ['planning.strategy'],
          executionMode: 'execute',
          dependencies: ['1'],
          riskLevel: 'low',
          requiredIntegrations: [],
        },
        {
          id: '3',
          description: 'Acquire high-fit leads',
          requiredCapabilities: ['data.parse', 'research.search'],
          executionMode: 'execute',
          dependencies: ['2'],
          riskLevel: 'low',
          requiredIntegrations: [],
        },
        {
          id: '4',
          description: 'Filter leads for quality',
          requiredCapabilities: ['data.filter'],
          executionMode: 'execute',
          dependencies: ['3'],
          riskLevel: 'low',
          requiredIntegrations: [],
        },
        {
          id: '5',
          description: 'Primary outreach (email)',
          requiredCapabilities: ['email.send'],
          executionMode: 'execute',
          dependencies: ['4'],
          riskLevel: 'low',
          requiredIntegrations: ['gmail'],
          unblockAction: 'connect_gmail',
        },
        {
          id: '6',
          description: 'Monitor replies and qualify leads',
          requiredCapabilities: ['email.pollReplies'],
          executionMode: 'execute',
          dependencies: ['5'],
          riskLevel: 'low',
          requiredIntegrations: ['gmail'],
        },
        {
          id: '7',
          description: 'Escalate to next channel if needed',
          requiredCapabilities: ['messaging.send'],
          executionMode: 'assisted_execute',
          dependencies: ['6'],
          riskLevel: 'medium',
          requiredIntegrations: [],
          unblockAction: 'approve_step',
        },
        {
          id: '8',
          description: 'Route qualified leads to booking/checkout',
          requiredCapabilities: ['email.send', 'calendar.schedule'],
          executionMode: 'execute',
          dependencies: ['6'],
          riskLevel: 'low',
          requiredIntegrations: [],
        }
      )
      break

    case 'APPLY_JOBS':
      steps.push(
        {
          id: '1',
          description: 'Search for job listings matching criteria',
          requiredCapabilities: ['research.search'],
          executionMode: 'execute',
          riskLevel: 'low',
          requiredIntegrations: [],
        },
        {
          id: '2',
          description: 'Generate personalized application materials',
          requiredCapabilities: ['content.generate'],
          executionMode: 'execute',
          dependencies: ['1'],
          riskLevel: 'low',
          requiredIntegrations: [],
        },
        {
          id: '3',
          description: 'Fill and submit job applications',
          requiredCapabilities: ['browser.fillForm', 'browser.submit'],
          executionMode: 'ask_user', // High risk - requires approval
          dependencies: ['2'],
          riskLevel: 'high',
          requiredIntegrations: ['browser'],
          unblockAction: 'approve_step',
        }
      )
      break

    case 'RUN_SOCIAL':
      steps.push(
        {
          id: '1',
          description: 'Generate social media content',
          requiredCapabilities: ['content.generate'],
          executionMode: 'execute',
          riskLevel: 'low',
          requiredIntegrations: [],
        },
        {
          id: '2',
          description: 'Schedule and publish posts',
          requiredCapabilities: ['social.publish'],
          executionMode: 'execute',
          dependencies: ['1'],
          riskLevel: 'medium',
          requiredIntegrations: ['social'],
          unblockAction: 'add_credentials_social',
        }
      )
      break
  }

  return {
    steps,
    requiredIntegrations: extractRequiredIntegrations(steps),
    canExecuteFully: true,
    simulationCount: 0,
  }
}

/**
 * Generate plan for custom goals (LLM-based)
 */
async function generateCustomGoalPlan(
  intentText: string,
  constraints: ExecutionConstraints,
  userId: string,
  intentMode?: IntentMode,
  routerOutput?: RouterOutput | null
): Promise<ExecutionPlan> {
  const openai = getOpenAIClient()
  const supabase = await createClient()

  // Check user's plan to determine execution mode
  const { data: subscription } = await supabase
    .from('user_subscriptions')
    .select('plan_id, status')
    .eq('user_id', userId)
    .eq('status', 'active')
    .single()

  // CRITICAL: Respect router output - use domain and actionability for better planning
  const isExecutionMode = intentMode === 'EXECUTE'
  const defaultMode: ExecutionMode = isExecutionMode ? 'execute' : 'simulate_with_output'
  
  const domain = routerOutput?.domain || 'other'
  const actionability = routerOutput?.actionability || 'pure_content'

  // PHASE 4: Retrieve safe memory for domain
  const memory = await retrieveSafeMemory({
    domain,
    mode: intentMode || 'THINK',
    intentText,
    userId,
  })

  // Validate memory safety
  const memorySafety = validateMemorySafety(memory, routerOutput || {} as RouterOutput, intentText)
  if (!memorySafety.safe) {
    console.warn('Memory safety warnings:', memorySafety.warnings)
  }

  // Apply memory to planning (as suggestions, not overrides)
  const memoryContext = applyMemoryToPlanning(memory, routerOutput || {} as RouterOutput, intentText)

  // PHASE 2: Build prompt based on router output - STRICT MODE ENFORCEMENT
  let modeInstruction = ''
  if (intentMode === 'THINK') {
    modeInstruction = `CRITICAL: The user wants CONTENT GENERATION only. You are NOT allowed to execute real-world actions.

STRICT RULES:
- Domain: ${domain}
- Actionability: ${actionability}
- Generate content, scripts, copy, explanations, ideas ONLY
- ALL steps MUST use "simulate_with_output" execution mode
- FORBIDDEN capabilities: email.send, browser.submit, browser.fillForm, calendar.create, messaging.send, sms.send
- ONLY allowed capability: content.generate (or pure chat response)
- NO execution steps, NO real integrations, NO external actions
- Respond with content only, no execution, no planning steps that involve real actions

If you generate ANY step with email.send, browser.submit, or other execution capabilities, the plan will be REJECTED.`
  } else if (intentMode === 'PREPARE') {
    modeInstruction = `CRITICAL: The user wants PLANNING/PREPARATION only. You are NOT allowed to execute real-world actions.

STRICT RULES:
- Domain: ${domain}
- Actionability: ${actionability}
- Create plans, structure campaigns, draft assets ONLY
- ALL steps MUST use "simulate_with_output" execution mode
- FORBIDDEN capabilities: email.send, browser.submit, browser.fillForm, calendar.create, messaging.send, sms.send
- ALLOWED: content.generate, planning capabilities (drafting, structuring)
- NO execution steps, NO real integrations, NO external actions
- Prepare content/assets, no execution

If you generate ANY step with email.send, browser.submit, or other execution capabilities, the plan will be REJECTED.`
  } else {
    modeInstruction = `The user wants REAL EXECUTION. You may plan and execute real-world actions.
- Domain: ${domain}
- Actionability: ${actionability}
- You are allowed to execute real automation
- Use "execute" for real actions when appropriate
- You are NOT allowed to execute unless the user explicitly requests real-world action.
- When in doubt, ask.`
  }

  const prompt = `You are an execution planner. Break down this user intent into concrete, executable steps.

${modeInstruction}

User Intent: "${intentText}"

User Intent: "${intentText}"

Constraints:
- Speed: ${constraints.speed || 'normal'}
- Risk Tolerance: ${constraints.riskTolerance || 'medium'}
- Max Steps: ${constraints.maxSteps || 10}
${memoryContext.suggestions.length > 0 ? `\nMemory-based suggestions (use if not specified):\n${memoryContext.suggestions.map(s => `- ${s}`).join('\n')}` : ''}

EXECUTION SPECTRUM - Classify each step into one of:
1. "execute" - Real automation (email.send, data.parse, content.generate)
2. "assisted_execute" - User approval, one-click execution (browser actions, form submissions)
3. "browser_operator" - Playwright-guided execution (complex web tasks)
4. "simulate_with_output" - Generate realistic output when blocked (research, integrations unavailable)
5. "ask_user" - Requires user input/clarification

NEVER use "can't" or "impossible". Always classify into one of the above.

${PLANNER_OPEN_WORLD_INSTRUCTION}

Available capabilities (use when they fit; for any other action, describe the step and the system will resolve it):
${await getPlannerCapabilityList()}

NEVER say "can't" or "impossible". Always provide a path forward.

For each step, provide:
1. A clear description
2. Required capabilities (from list above)
3. Execution mode (from spectrum above)
4. Dependencies (step numbers that must complete first)
5. unblockCondition (if paused, what's needed to continue)

Return a JSON object with:
{
  "steps": [
    {
      "id": "1",
      "description": "Clear step description",
      "requiredCapabilities": ["capability.name"],
      "executionMode": "execute" | "assisted_execute" | "browser_operator" | "simulate_with_output" | "ask_user",
      "dependencies": [],
      "unblockCondition": "What's needed if this step is paused (e.g., 'Connect Gmail', 'Approve action', 'Provide credentials')"
    }
  ]
}

CONNECTOR RULES (JIT):
- Prefer steps that do NOT require connectors (content, browser, assisted) unless the request explicitly needs a connector (e.g. "send from my Gmail").
- If a step truly requires a connector (e.g. send_email, calendar_create), the system will pause at that step and show a single "Connect X" CTA when the user has not connected it; no need to avoid the step.
- When a connector is required, prefer offering a fallback in the step description if possible (e.g. "Send email via Gmail, or create draft for user to send").

CRITICAL RULES:
- Always produce a plan, even if mostly simulated
- Never say "can't" - use simulate_with_output instead
- Break complex tasks into 5-15 concrete steps
- Each step must be actionable or clearly explain why it's paused
- unblockCondition must be specific and actionable
- You are NOT allowed to execute unless the user explicitly requests real-world action
- When in doubt, ask

Keep steps concrete and actionable. Maximum ${constraints.maxSteps || 15} steps.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a precise execution planner. Always return valid JSON arrays.',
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
      throw new Error('No response from planner')
    }

    const parsed = JSON.parse(content)
    // Handle both { steps: [...] } and direct array formats
    let steps: PlanStep[] = Array.isArray(parsed) 
      ? parsed 
      : Array.isArray(parsed.steps) 
        ? parsed.steps 
        : []

    // If no steps generated, create a fallback plan (NEVER return empty)
    if (steps.length === 0) {
      steps = [{
        id: '1',
        description: `Analyzing and planning: ${intentText.substring(0, 80)}...`,
        requiredCapabilities: ['content.generate'],
        executionMode: 'simulate_with_output',
        dependencies: [],
        metadata: { fallback: true },
      }]
    }

    // PHASE 1: Filter out execution capabilities for THINK/PREPARE modes
    // NEVER show "send emails" steps in THINK/PREPARE
    const FORBIDDEN_CAPABILITIES = [
      'email.send',
      'browser.submit',
      'browser.fillForm',
      'calendar.create',
      'messaging.send',
      'sms.send',
    ]
    
    if (intentMode === 'THINK' || intentMode === 'PREPARE') {
      steps = steps.filter(step => {
        const capabilities = Array.isArray(step.requiredCapabilities)
          ? step.requiredCapabilities
          : []
        const hasForbiddenCapability = capabilities.some(cap => 
          FORBIDDEN_CAPABILITIES.some(forbidden => cap.includes(forbidden))
        )
        return !hasForbiddenCapability
      })
    }

    // Validate and normalize steps with Phase 1 enhancements
    const validatedSteps = steps.map((step, index) => {
      const capabilities = Array.isArray(step.requiredCapabilities)
        ? step.requiredCapabilities
        : []
      
      // PHASE 1: Additional safety check - remove any execution capabilities that slipped through
      const safeCapabilities = (intentMode === 'THINK' || intentMode === 'PREPARE')
        ? capabilities.filter(cap => 
            !FORBIDDEN_CAPABILITIES.some(forbidden => cap.includes(forbidden))
          )
        : capabilities
      
      // If all capabilities were filtered out, default to content.generate
      const finalCapabilities = safeCapabilities.length > 0 
        ? safeCapabilities 
        : ['content.generate']
      
      // Extract required integrations from capabilities
      const requiredIntegrations = extractRequiredIntegrations([{
        requiredCapabilities: finalCapabilities,
      } as PlanStep])
      
      // Determine risk level based on execution mode and capabilities
      let riskLevel: 'low' | 'medium' | 'high' = 'low'
      if (step.executionMode === 'ask_user' || finalCapabilities.includes('browser.submit')) {
        riskLevel = 'high'
      } else if (finalCapabilities.includes('email.send') || finalCapabilities.includes('browser.fillForm')) {
        riskLevel = 'medium'
      }
      
      // Determine unblock action based on required integrations and capabilities
      let unblockAction: string | undefined
      if (requiredIntegrations.includes('gmail')) {
        unblockAction = 'connect_gmail'
      } else if (capabilities.includes('data.parse') && step.description.toLowerCase().includes('lead')) {
        unblockAction = 'upload_csv'
      } else if (step.executionMode === 'ask_user') {
        unblockAction = 'approve_step'
      } else if (requiredIntegrations.length > 0) {
        unblockAction = `add_credentials_${requiredIntegrations[0]}`
      }
      
      return {
        id: step.id || `${index + 1}`,
        description: step.description || `Step ${index + 1}`,
        requiredCapabilities: finalCapabilities, // Use filtered capabilities
        executionMode: (step.executionMode || defaultMode) as ExecutionMode,
        dependencies: step.dependencies || [],
        metadata: step.metadata || {},
        // Phase 1 enhancements
        riskLevel,
        requiredIntegrations,
        unblockAction,
      }
    })

    const requiredIntegrations = extractRequiredIntegrations(validatedSteps)
    const simulationCount = validatedSteps.filter(s => s.executionMode === 'simulate_with_output').length

    const plan: ExecutionPlan = {
      steps: validatedSteps,
      requiredIntegrations,
      canExecuteFully: simulationCount === 0,
      simulationCount,
    }

    // PHASE 5: Check planner against user rules (CRITICAL - rules override everything)
    if (userId && routerOutput) {
      try {
        // Convert to canonical before checking rules
        const canonicalPlan = toCanonicalPlan(plan)
        const ruleCheck = await checkPlannerAgainstRules(userId, canonicalPlan, routerOutput)
        if (!ruleCheck.passed && ruleCheck.shouldRollback) {
          // Plan violates user rules - reject plan
          throw new Error(`Plan violates user rule: ${ruleCheck.violations[0]?.ruleText || 'Unknown rule'}`)
        }
      } catch (error) {
        console.warn('Planner rule check failed:', error)
        // If rule check fails, still proceed (don't block on rule check errors)
      }
    }

    // PHASE 3: Verify plan against capability contracts
    const verification = await verifyPlan(plan, routerOutput, userId)
    
    // PHASE 4: Track verification metrics (for tuning)
    const verificationMetrics = {
      rejected: !verification.valid,
      errorCount: verification.errors.length,
      warningCount: verification.warnings.length,
      rejectionReasons: verification.errors,
      timestamp: new Date().toISOString(),
    }
    
    // Store metrics (could be logged to analytics or database)
    if (verificationMetrics.rejected) {
      console.log('Plan verification metrics:', verificationMetrics)
    }
    
    if (!verification.valid) {
      // Plan failed verification - log errors
      console.error('Plan verification failed:', verification.errors)
      
      // If critical errors, add error step
      if (verification.errors.length > 0) {
        plan.steps.push({
          id: 'error',
          description: `Plan verification failed: ${verification.errors.join('; ')}`,
          requiredCapabilities: ['content.generate'],
          executionMode: 'ask_user',
          dependencies: [],
          metadata: {
            verificationErrors: verification.errors,
            verificationWarnings: verification.warnings,
            missingInputs: verification.missingInputs,
            verificationMetrics,
          },
        })
      }
    }

    // Add verification metadata to plan (for debugging)
    ;(plan as any).verification = verification
    ;(plan as any).verificationMetrics = verificationMetrics

    return plan
  } catch (error: any) {
    console.error('Error generating plan:', error)
    
    // Fallback: simple single-step plan
    return {
      steps: [
        {
          id: '1',
          description: `Execute: ${intentText}`,
          requiredCapabilities: ['content.generate'],
          executionMode: defaultMode,
        },
      ],
      requiredIntegrations: [],
      canExecuteFully: defaultMode === 'execute',
      simulationCount: defaultMode === 'simulate_with_output' ? 1 : 0,
    }
  }
}

/**
 * Extract required integrations from plan steps
 */
function extractRequiredIntegrations(steps: PlanStep[]): string[] {
  const integrations = new Set<string>()

  for (const step of steps) {
    for (const capability of step.requiredCapabilities) {
      // Map capabilities to integrations
      if (capability.includes('gmail') || capability.includes('email')) {
        integrations.add('gmail')
      }
      if (capability.includes('calendly') || capability.includes('calendar')) {
        integrations.add('calendly')
      }
      if (capability.includes('browser')) {
        integrations.add('browser')
      }
      if (capability.includes('social') || capability.includes('instagram') || capability.includes('twitter')) {
        integrations.add('social')
      }
    }
  }

  return Array.from(integrations)
}
