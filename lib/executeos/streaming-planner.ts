/**
 * Streaming Planner
 * 
 * Enhanced planner that streams plan steps as they are generated
 * Uses OpenAI streaming API to parse steps incrementally
 */

import { getOpenAIClient } from '@/lib/openai'
import type { PlanStep, ExecutionPlan, ExecutionConstraints } from './planner'
import type { RouterOutput } from './router'
import type { IntentMode } from './intent-gating'
import { getPlannerCapabilityList, PLANNER_OPEN_WORLD_INSTRUCTION } from './planner-capabilities'

export interface StreamingPlannerOptions {
  intentText: string
  constraints: ExecutionConstraints
  userId: string
  intentMode?: IntentMode
  routerOutput?: RouterOutput | null
  onStep?: (step: PlanStep, index: number, total: number) => void
  onComplete?: (plan: ExecutionPlan) => void
  onError?: (error: Error) => void
}

/**
 * Generate execution plan with streaming support
 * Streams steps as they are parsed from LLM response
 */
export async function generateExecutionPlanStreaming(
  options: StreamingPlannerOptions
): Promise<ExecutionPlan> {
  const { intentText, constraints, userId, intentMode, routerOutput, onStep, onComplete, onError } = options
  
  const openai = getOpenAIClient()
  const capabilityList = await getPlannerCapabilityList()
  
  // Build prompt (same as regular planner)
  const modeInstruction = intentMode === 'THINK' || intentMode === 'PREPARE'
    ? `IMPORTANT: User wants ${intentMode === 'THINK' ? 'content only' : 'a plan only'}. DO NOT include execution steps like "send email", "post message", "create calendar event". Only include planning, research, or content generation steps.`
    : ''

  const prompt = `You are an execution planner. Break down this user intent into concrete, executable steps.

${modeInstruction}

User Intent: "${intentText}"

Constraints:
- Speed: ${constraints.speed || 'normal'}
- Risk Tolerance: ${constraints.riskTolerance || 'medium'}
- Max Steps: ${constraints.maxSteps || 10}

EXECUTION SPECTRUM - Classify each step into one of:
1. "execute" - Real automation (email.send, data.parse, content.generate)
2. "assisted_execute" - User approval, one-click execution (browser actions, form submissions)
3. "browser_operator" - Playwright-guided execution (complex web tasks)
4. "simulate_with_output" - Generate realistic output when blocked (research, integrations unavailable)
5. "ask_user" - Requires user input/clarification

NEVER use "can't" or "impossible". Always classify into one of the above.

${PLANNER_OPEN_WORLD_INSTRUCTION}

Available capabilities (use when they fit; for any other action, describe the step and the system will resolve it):
${capabilityList}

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
    const steps: PlanStep[] = []
    let buffer = ''
    let inStepsArray = false
    let currentStep: Partial<PlanStep> | null = null
    let stepIndex = 0
    
    // Use streaming API with JSON mode for better parsing
    const stream = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a precise execution planner. Return valid JSON with a "steps" array. Stream the response naturally.',
        },
        { role: 'user', content: prompt },
      ],
      temperature: 0.3,
      response_format: { type: 'json_object' },
      stream: true,
    })

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content || ''
      if (!content) continue
      
      buffer += content
      
      // Try to parse complete steps incrementally
      // Look for complete step objects in the buffer
      try {
        // Find all step objects that are complete (have closing brace)
        const stepMatches = buffer.matchAll(/\{"id"\s*:\s*"(\d+)"[^}]*"description"\s*:\s*"([^"]+)"[^}]*\}/g)
        
        for (const match of stepMatches) {
          try {
            const stepJson = match[0]
            const parsedStep = JSON.parse(stepJson)
            
            // Check if we've already processed this step
            if (steps.find(s => s.id === parsedStep.id)) continue
            
            const step: PlanStep = {
              id: parsedStep.id || String(stepIndex + 1),
              description: parsedStep.description || '',
              requiredCapabilities: Array.isArray(parsedStep.requiredCapabilities)
                ? parsedStep.requiredCapabilities
                : ['content.generate'],
              executionMode: (parsedStep.executionMode as any) || 'simulate_with_output',
              dependencies: Array.isArray(parsedStep.dependencies) ? parsedStep.dependencies : [],
              metadata: parsedStep.metadata || {},
            }
            
            steps.push(step)
            stepIndex++
            
            // Call onStep callback
            onStep?.(step, stepIndex - 1, 0) // total unknown until complete
          } catch (parseError) {
            // Skip incomplete step JSON
            continue
          }
        }
      } catch (error) {
        // Continue parsing, don't fail on partial JSON
      }
    }
    
    // Final parse of complete JSON
    let finalPlan: ExecutionPlan
    try {
      const parsed = JSON.parse(buffer)
      const parsedSteps: PlanStep[] = Array.isArray(parsed.steps)
        ? parsed.steps
        : Array.isArray(parsed)
          ? parsed
          : []
      
      // Merge streamed steps with parsed steps (prefer parsed for accuracy)
      if (parsedSteps.length > 0) {
        finalPlan = {
          steps: parsedSteps,
          estimatedTotalDuration: undefined,
          requiredIntegrations: extractRequiredIntegrations(parsedSteps),
          canExecuteFully: parsedSteps.every(s => s.executionMode !== 'ask_user'),
          simulationCount: parsedSteps.filter(s => s.executionMode === 'simulate_with_output').length,
        }
      } else if (steps.length > 0) {
        // Use streamed steps if parsing failed
        finalPlan = {
          steps,
          estimatedTotalDuration: undefined,
          requiredIntegrations: extractRequiredIntegrations(steps),
          canExecuteFully: steps.every(s => s.executionMode !== 'ask_user'),
          simulationCount: steps.filter(s => s.executionMode === 'simulate_with_output').length,
        }
      } else {
        // Fallback plan
        finalPlan = {
          steps: [{
            id: '1',
            description: `Analyzing and planning: ${intentText.substring(0, 80)}...`,
            requiredCapabilities: ['content.generate'],
            executionMode: 'simulate_with_output',
            dependencies: [],
            metadata: { fallback: true },
          }],
          estimatedTotalDuration: undefined,
          requiredIntegrations: [],
          canExecuteFully: false,
          simulationCount: 1,
        }
      }
    } catch (error) {
      // Use streamed steps or fallback
      if (steps.length > 0) {
        finalPlan = {
          steps,
          estimatedTotalDuration: undefined,
          requiredIntegrations: extractRequiredIntegrations(steps),
          canExecuteFully: steps.every(s => s.executionMode !== 'ask_user'),
          simulationCount: steps.filter(s => s.executionMode === 'simulate_with_output').length,
        }
      } else {
        finalPlan = {
          steps: [{
            id: '1',
            description: `Analyzing and planning: ${intentText.substring(0, 80)}...`,
            requiredCapabilities: ['content.generate'],
            executionMode: 'simulate_with_output',
            dependencies: [],
            metadata: { fallback: true },
          }],
          estimatedTotalDuration: undefined,
          requiredIntegrations: [],
          canExecuteFully: false,
          simulationCount: 1,
        }
      }
    }
    
    // Filter forbidden capabilities for THINK/PREPARE
    if (intentMode === 'THINK' || intentMode === 'PREPARE') {
      const FORBIDDEN_CAPABILITIES = [
        'email.send',
        'browser.submit',
        'browser.fillForm',
        'calendar.create',
        'messaging.send',
        'sms.send',
      ]
      
      finalPlan.steps = finalPlan.steps.filter(step => {
        const capabilities = Array.isArray(step.requiredCapabilities)
          ? step.requiredCapabilities
          : []
        return !capabilities.some(cap => 
          FORBIDDEN_CAPABILITIES.some(forbidden => cap.includes(forbidden))
        )
      })
    }
    
    // Call onComplete callback
    onComplete?.(finalPlan)
    
    return finalPlan
  } catch (error: any) {
    onError?.(error)
    throw error
  }
}

/**
 * Extract required integrations from plan steps
 */
function extractRequiredIntegrations(steps: PlanStep[]): string[] {
  const integrations = new Set<string>()
  
  for (const step of steps) {
    const capabilities = Array.isArray(step.requiredCapabilities)
      ? step.requiredCapabilities
      : []
    
    for (const cap of capabilities) {
      if (cap.includes('email')) integrations.add('gmail')
      if (cap.includes('calendar')) integrations.add('google')
      if (cap.includes('drive') || cap.includes('sheets')) integrations.add('google')
      if (cap.includes('slack')) integrations.add('slack')
      if (cap.includes('notion')) integrations.add('notion')
    }
  }
  
  return Array.from(integrations)
}
