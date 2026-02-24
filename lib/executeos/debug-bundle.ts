/**
 * Debug Bundle Generator
 * 
 * PHASE 7: Automated Bug Triage
 * 
 * When a user reports "did wrong thing":
 * Generate a one-click DEV action debug bundle
 */

import { getTrace } from './performance-instrumentation'
import { getLastTurnTraces, getTurnTrace } from './turn-trace'
import { createClient } from '@/lib/supabase/server'

export interface DebugBundle {
  requestId: string
  timestamp: string
  userMessage: string
  routerOutput?: {
    mode: string
    domain: string
    actionability: string
    confidence: {
      mode: number
      domain: number
      actionability: number
    }
    requiresClarification: boolean
  }
  modeSelected?: string // PHASE 6: Explicit mode selected
  fastPathUsed?: {
    router?: boolean
    skipPlanner?: boolean
    skipVerifier?: boolean
  }
  cacheHits?: {
    router?: boolean
    clarifier?: boolean
    memory?: boolean
    planner?: boolean
  }
  timings?: {
    t_router_ms?: number
    t_clarifier_ms?: number
    t_memory_ms?: number
    t_planner_ms?: number
    t_verifier_ms?: number
    t_response_ms?: number
    total_ms: number
  }
  modelCalls?: Array<{
    stage: string
    model_name: string
    duration_ms: number
    tokens_in?: number
    tokens_out?: number
  }>
  selectedCapabilities?: string[]
  capabilitiesAttempted?: string[] // PHASE 6: All capabilities attempted
  plan?: {
    steps: Array<{
      id: string
      description: string
      requiredCapabilities: string[]
      executionMode: string
    }>
  }
  lastEvents?: Array<{
    id: string
    kind: string
    message: string
    timestamp: string
    data?: any
  }>
  executionBlockedReason?: string // PHASE 6: Why execution was blocked (if any)
  errors?: string[]
  // PHASE 0: Turn traces
  turnTrace?: any // Full turn trace for this request
  lastTurnTraces?: any[] // Last 50 turn traces
}

/**
 * Generate debug bundle for a request
 */
export async function generateDebugBundle(
  requestId: string,
  goalId?: string,
  runId?: string
): Promise<DebugBundle | null> {
  // Get performance trace
  const trace = getTrace(requestId)
  if (!trace) {
    return null
  }

  const bundle: DebugBundle = {
    requestId: trace.requestId,
    timestamp: trace.timestamp,
    userMessage: trace.message, // Use 'message' instead of 'userMessage'
    routerOutput: trace.mode && trace.domain
      ? {
          mode: trace.mode,
          domain: trace.domain,
          actionability: 'pure_content', // Default since not stored in trace
          confidence: {
            mode: 1,
            domain: 1,
            actionability: 1,
          },
          requiresClarification: false,
        }
      : undefined,
    modeSelected: trace.mode, // PHASE 6: Explicit mode
    fastPathUsed: trace.fastPathUsed,
    cacheHits: trace.cacheHits,
    timings: trace.timings,
    modelCalls: trace.modelCalls,
  }

  // Get plan and capabilities from run metadata (if available)
  if (runId) {
    try {
      const supabase = await createClient()
      const { data: run } = await supabase
        .from('execution_runs')
        .select('execution_plan, metadata')
        .eq('id', runId)
        .single()

      if (run) {
        if (run.execution_plan) {
          bundle.plan = {
            steps: run.execution_plan.map((step: any) => ({
              id: step.id,
              description: step.description,
              requiredCapabilities: step.requiredCapabilities || [],
              executionMode: step.executionMode || 'unknown',
            })),
          }

          // Extract selected capabilities
          const allCapabilities = new Set<string>()
          run.execution_plan.forEach((step: any) => {
            if (step.requiredCapabilities) {
              step.requiredCapabilities.forEach((cap: string) => allCapabilities.add(cap))
            }
          })
          bundle.selectedCapabilities = Array.from(allCapabilities)
          bundle.capabilitiesAttempted = Array.from(allCapabilities) // PHASE 6: Same for now
          
          // PHASE 6: Check for execution blocked reason
          if (run.metadata?.executionBlocked) {
            bundle.executionBlockedReason = run.metadata.executionBlocked.reason
          }
        }
      }
    } catch (error) {
      console.warn('Failed to get run metadata:', error)
    }
  }

  // Get last 50 events (if goalId provided)
  if (goalId) {
    try {
      const supabase = await createClient()
      const { data: events } = await supabase
        .from('execution_events')
        .select('id, kind, message, created_at, data')
        .eq('goal_id', goalId)
        .order('created_at', { ascending: false })
        .limit(50)

      if (events) {
        bundle.lastEvents = events.map((e: any) => ({
          id: e.id,
          kind: e.kind,
          message: e.message,
          timestamp: e.created_at,
          data: e.data,
        }))
      }
    } catch (error) {
      console.warn('Failed to get events:', error)
    }
  }

  // PHASE 0: Add turn trace for this request
  const turnTrace = getTurnTrace(requestId)
  if (turnTrace) {
    bundle.turnTrace = turnTrace
  }

  // PHASE 0: Add last 50 turn traces
  bundle.lastTurnTraces = getLastTurnTraces(50)

  return bundle
}

/**
 * Format debug bundle as JSON string
 */
export function formatDebugBundle(bundle: DebugBundle): string {
  return JSON.stringify(bundle, null, 2)
}

/**
 * Format debug bundle as markdown
 */
export function formatDebugBundleMarkdown(bundle: DebugBundle): string {
  return `# Debug Bundle

**Request ID**: ${bundle.requestId}
**Timestamp**: ${bundle.timestamp}
**User Message**: "${bundle.userMessage}"

## Router Output

- **Mode**: ${bundle.routerOutput?.mode || 'unknown'}
- **Mode Selected**: ${bundle.modeSelected || bundle.routerOutput?.mode || 'unknown'}
- **Domain**: ${bundle.routerOutput?.domain || 'unknown'}
- **Actionability**: ${bundle.routerOutput?.actionability || 'unknown'}
- **Confidence**: 
  - Mode: ${bundle.routerOutput?.confidence.mode || 0}
  - Domain: ${bundle.routerOutput?.confidence.domain || 0}
  - Actionability: ${bundle.routerOutput?.confidence.actionability || 0}
- **Requires Clarification**: ${bundle.routerOutput?.requiresClarification ? 'Yes' : 'No'}

## Fast Path

- Router: ${bundle.fastPathUsed?.router ? '✅' : '❌'}
- Skip Planner: ${bundle.fastPathUsed?.skipPlanner ? '✅' : '❌'}
- Skip Verifier: ${bundle.fastPathUsed?.skipVerifier ? '✅' : '❌'}

## Cache Hits

- Router: ${bundle.cacheHits?.router ? '✅' : '❌'}
- Clarifier: ${bundle.cacheHits?.clarifier ? '✅' : '❌'}
- Memory: ${bundle.cacheHits?.memory ? '✅' : '❌'}
- Planner: ${bundle.cacheHits?.planner ? '✅' : '❌'}

## Timings (ms)

- Router: ${bundle.timings?.t_router_ms || 0}
- Clarifier: ${bundle.timings?.t_clarifier_ms || 0}
- Memory: ${bundle.timings?.t_memory_ms || 0}
- Planner: ${bundle.timings?.t_planner_ms || 0}
- Verifier: ${bundle.timings?.t_verifier_ms || 0}
- Response: ${bundle.timings?.t_response_ms || 0}
- **Total**: ${bundle.timings?.total_ms || 0}

## Model Calls

${bundle.modelCalls?.map(call => `- ${call.stage} (${call.model_name}): ${call.duration_ms}ms`).join('\n') || 'None'}

## Selected Capabilities

${bundle.selectedCapabilities?.join(', ') || 'None'}

## Capabilities Attempted

${bundle.capabilitiesAttempted?.join(', ') || 'None'}

## Execution Blocked Reason

${bundle.executionBlockedReason || 'None'}

## Plan Steps

${bundle.plan?.steps.map(step => `- ${step.id}: ${step.description} (${step.executionMode})`).join('\n') || 'None'}

## Last Events (${bundle.lastEvents?.length || 0})

${bundle.lastEvents?.slice(0, 10).map(e => `- [${e.kind}] ${e.message}`).join('\n') || 'None'}
`
}
