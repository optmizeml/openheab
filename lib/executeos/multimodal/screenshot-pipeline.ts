/**
 * Screenshot Pipeline - PHASE 3
 * 
 * Screenshot -> Action Plan -> Execute via local operator or server operator
 * 
 * Flow:
 * 1. Analyze screenshot (vision model)
 * 2. Extract actionable items
 * 3. Generate action plan
 * 4. Execute via local operator or server operator
 * 5. Generate proof bundle
 */

import { getOpenAIClient } from '@/lib/openai'
import { generateExecutionPlan, type ExecutionPlan } from '../planner'
import { sendActionToLocalOperator, type LocalOperatorAction } from '../local-operator'
import { executeBrowserAction, type BrowserAction } from '../browser-operator'
import { generateOutcomeContract } from '../outcome-contracts'
import { generateProofSummary, type ProofSummary } from '../proof-engine'
import type { RouterOutput } from '../router'

export interface ScreenshotAnalysis {
  description: string
  actionableItems: Array<{
    item: string
    action: 'click' | 'type' | 'select' | 'navigate' | 'extract' | 'other'
    selector?: string
    value?: string
    url?: string
    confidence: number
  }>
  context: {
    pageTitle?: string
    url?: string
    elements: Array<{
      type: string
      text?: string
      selector?: string
    }>
  }
}

export interface ScreenshotActionPlan {
  screenshot: string // Base64 or URL
  analysis: ScreenshotAnalysis
  plan: ExecutionPlan
  outcomeContract: any
  executionMethod: 'local_operator' | 'server_operator' | 'assisted' | 'delegated'
}

export interface ScreenshotExecutionResult {
  success: boolean
  plan: ScreenshotActionPlan
  executedActions: Array<{
    action: string
    success: boolean
    result?: any
    proof?: any
  }>
  proofBundle: ProofSummary
  error?: string
}

/**
 * Analyze screenshot and generate action plan
 */
export async function analyzeScreenshotAndPlan(
  screenshot: string, // Base64 or URL
  userId: string,
  intent?: string // Optional user intent
): Promise<ScreenshotActionPlan> {
  const openai = getOpenAIClient()

  // Analyze screenshot with vision model
  const analysis = await analyzeScreenshot(screenshot, intent)

  // Generate execution plan from actionable items
  const plan = await generatePlanFromScreenshot(analysis, userId, intent)

  // Generate outcome contract
  const outcomeContract = await generateOutcomeContract(
    intent || 'Execute actions from screenshot',
    {
      mode: 'EXECUTE',
      domain: 'admin',
      actionability: 'requires_external_action',
      confidence: { mode: 0.8, domain: 0.8, actionability: 0.8 },
      reasoning: { mode: 'Screenshot analysis', domain: 'admin', actionability: 'Screenshot analysis' },
      requiresClarification: false,
    } as RouterOutput,
    {
      class: 'native_execution',
      executionPath: {
        method: 'browser',
        steps: plan.steps.map(step => ({
          action: step.description,
          selector: step.requiredCapabilities[0] || '',
        })),
      },
    } as any,
    userId
  )

  // Determine execution method
  const executionMethod = determineExecutionMethod(userId, analysis)

  return {
    screenshot,
    analysis,
    plan,
    outcomeContract,
    executionMethod,
  }
}

/**
 * Analyze screenshot with vision model
 */
async function analyzeScreenshot(
  screenshot: string,
  intent?: string
): Promise<ScreenshotAnalysis> {
  const openai = getOpenAIClient()

  const prompt = intent
    ? `Analyze this screenshot and identify actionable items based on the user's intent: "${intent}"
    
For each actionable item, identify:
1. What action can be taken (click, type, select, navigate, extract)
2. The element selector (if applicable)
3. The value to enter (if typing)
4. The URL to navigate to (if navigating)
5. Confidence level (0-1)

Also extract:
- Page title
- Current URL (if visible)
- All interactive elements (buttons, inputs, links, etc.)`
    : `Analyze this screenshot and identify all actionable items.

For each actionable item, identify:
1. What action can be taken (click, type, select, navigate, extract)
2. The element selector (if applicable)
3. The value to enter (if typing)
4. The URL to navigate to (if navigating)
5. Confidence level (0-1)

Also extract:
- Page title
- Current URL (if visible)
- All interactive elements (buttons, inputs, links, etc.)`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            {
              type: 'image_url',
              image_url: {
                url: screenshot.startsWith('data:') ? screenshot : `data:image/png;base64,${screenshot}`,
              },
            },
          ],
        },
      ],
      max_tokens: 2000,
      temperature: 0.3,
    })

    const content = response.choices[0]?.message?.content || ''

    // Parse structured response
    const parsed = parseScreenshotAnalysis(content)

    return parsed
  } catch (error) {
    console.error('Screenshot analysis failed:', error)
    throw error
  }
}

/**
 * Parse screenshot analysis from LLM response
 */
function parseScreenshotAnalysis(content: string): ScreenshotAnalysis {
  // Try to extract JSON if present
  const jsonMatch = content.match(/\{[\s\S]*\}/)
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0])
      return {
        description: parsed.description || content.substring(0, 200),
        actionableItems: parsed.actionableItems || [],
        context: parsed.context || {},
      }
    } catch (e) {
      // Fall through to heuristic parsing
    }
  }

  // Heuristic parsing
  const actionableItems: ScreenshotAnalysis['actionableItems'] = []
  
  // Look for action patterns
  const actionPatterns = [
    /(?:click|press|select)\s+(?:on\s+)?(?:the\s+)?(.+?)(?:button|link|element)/gi,
    /(?:type|enter|input)\s+(.+?)\s+(?:into|in)\s+(.+)/gi,
    /(?:navigate|go|visit)\s+(?:to\s+)?(https?:\/\/[^\s]+)/gi,
  ]

  for (const pattern of actionPatterns) {
    const matches = content.matchAll(pattern)
    for (const match of matches) {
      actionableItems.push({
        item: match[0],
        action: pattern.source.includes('click') ? 'click' : pattern.source.includes('type') ? 'type' : 'navigate',
        selector: match[1],
        value: pattern.source.includes('type') ? match[1] : undefined,
        url: pattern.source.includes('navigate') ? match[1] : undefined,
        confidence: 0.7,
      })
    }
  }

  return {
    description: content.substring(0, 200),
    actionableItems: actionableItems.length > 0 ? actionableItems : [
      {
        item: 'Analyze screenshot for actions',
        action: 'other',
        confidence: 0.5,
      },
    ],
    context: {},
    elements: [], // Empty elements array for DOM snapshot
  } as any // DOMSnapshot type may require elements, but we're creating a minimal snapshot
}

/**
 * Generate execution plan from screenshot analysis
 */
async function generatePlanFromScreenshot(
  analysis: ScreenshotAnalysis,
  userId: string,
  intent?: string
): Promise<ExecutionPlan> {
  // Convert actionable items to plan steps
  const steps = analysis.actionableItems.map((item, index) => ({
    id: `step_${index + 1}`,
    description: item.item,
    requiredCapabilities: [`browser.${item.action}`],
    executionMode: 'execute' as const,
    dependencies: index > 0 ? [`step_${index}`] : [],
    metadata: {
      selector: item.selector,
      value: item.value,
      url: item.url,
      confidence: item.confidence,
    },
  }))

  return {
    steps,
    estimatedTotalDuration: steps.length * 30, // 30 seconds per step
    // Note: ExecutionPlan doesn't have riskLevel or domain properties
    requiredIntegrations: [],
    canExecuteFully: true,
    simulationCount: 0,
  }
}

/**
 * Determine execution method
 */
function determineExecutionMethod(
  userId: string,
  analysis: ScreenshotAnalysis
): 'local_operator' | 'server_operator' | 'assisted' | 'delegated' {
  // Prefer local operator if available (better for authenticated sessions)
  // Check if local operator is available (would need to check extension status)
  // For now, default to server operator
  
  // If high confidence actions, use server operator
  const avgConfidence = analysis.actionableItems.reduce((sum, item) => sum + item.confidence, 0) / analysis.actionableItems.length
  
  if (avgConfidence > 0.8) {
    return 'server_operator'
  }
  
  // If low confidence, use assisted mode
  if (avgConfidence < 0.6) {
    return 'assisted'
  }
  
  return 'server_operator'
}

/**
 * Execute screenshot action plan
 */
export async function executeScreenshotPlan(
  plan: ScreenshotActionPlan,
  userId: string,
  runId: string
): Promise<ScreenshotExecutionResult> {
  const executedActions: ScreenshotExecutionResult['executedActions'] = []
  const proofItems: string[] = []

  try {
    for (const step of plan.plan.steps) {
      const action = plan.analysis.actionableItems[parseInt(step.id.split('_')[1]) - 1]
      
      if (!action) {
        continue
      }

      let result: any
      let proof: any

      if (plan.executionMethod === 'local_operator') {
        // Execute via local operator
        const localAction: LocalOperatorAction = {
          stepId: step.id,
          type: action.action as any,
          selector: action.selector,
          value: action.value,
          url: action.url,
          idempotencyKey: `${step.id}_${action.item}`,
          riskLevel: 'medium',
        }

        const localResult = await sendActionToLocalOperator(userId, localAction)
        result = localResult.result
        proof = localResult.proof
      } else if (plan.executionMethod === 'server_operator') {
        // Execute via server browser operator
        const browserAction: BrowserAction = {
          type: action.action as any,
          selector: action.selector,
          value: action.value,
          url: action.url,
        }

        const browserResult = await executeBrowserAction(
          {
            goalId: `goal_${Date.now()}`, // ExecutionPlan doesn't have goalId
            runId,
            userId,
            stepId: step.id,
          },
          browserAction
        )

        result = browserResult.result
        proof = {
          actionId: step.id,
          timestamp: new Date().toISOString(),
          screenshot: browserResult.screenshot,
        }
      } else {
        // Assisted or delegated - return plan for user
        result = { requiresUserAction: true, message: step.description }
        proof = {
          actionId: step.id,
          timestamp: new Date().toISOString(),
          assisted: true,
        }
      }

      executedActions.push({
        action: step.description,
        success: result?.success !== false,
        result,
        proof,
      })

      if (proof) {
        proofItems.push(`Executed: ${step.description}`)
      }
    }

    // Generate proof summary with screenshot proof anchor
    const proofSummary = generateProofSummary(
      'screenshot_execution', // ExecutionPlan doesn't have goalId
      {
        class: 'native_execution',
        executionPath: {
          method: plan.executionMethod,
          steps: plan.plan.steps.map(s => ({ action: s.description })),
        },
      } as any,
      plan.outcomeContract,
      undefined, // events
      {
        proofAnchors: [
          {
            type: 'screenshot',
            value: plan.screenshot,
            timestamp: new Date().toISOString(),
            description: 'Original screenshot that triggered execution',
          },
          ...executedActions
            .filter(a => a.proof)
            .map(a => ({
              type: 'action_result' as const,
              value: JSON.stringify(a.proof),
              timestamp: (a.proof as any)?.timestamp || new Date().toISOString(),
              description: a.action,
            })),
        ],
      }
    )

    return {
      success: executedActions.every(a => a.success),
      plan,
      executedActions,
      proofBundle: proofSummary,
    }
  } catch (error: any) {
    return {
      success: false,
      plan,
      executedActions,
      proofBundle: {
        handled: [],
        proof: proofItems,
        next: [],
      },
      error: error.message,
    }
  }
}
