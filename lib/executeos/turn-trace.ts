/**
 * Turn Trace System
 * 
 * PHASE 0: Ground Truth Instrumentation
 * 
 * Captures complete decision path for every user message:
 * - Input
 * - Router decision
 * - Intent mode
 * - Domain
 * - Confidence
 * - Selected operator/pack
 * - Capability resolution path
 * - Execution enabled flag
 * - Chosen connector
 * - Fallback reason
 */

import type { RouterOutputCanonical } from './types/canonical'
import type { RouterOutput } from './router'

export interface TurnTrace {
  // Identity
  requestId: string
  userId?: string
  timestamp: string
  
  // Input
  input: {
    message: string
    executionEnabled: boolean
    runId?: string
  }
  
  // Router Decision
  routerDecision?: {
    mode: 'THINK' | 'PREPARE' | 'EXECUTE'
    domain: string
    actionability: 'pure_content' | 'plan_only' | 'requires_external_action'
    confidence: {
      mode: number
      domain: number
      actionability: number
    }
    requiresClarification: boolean
    clarificationQuestion?: string
    clarificationOptions?: Array<{ label: string; value: string }>
  }
  
  // Intent Analysis
  intentMode?: 'THINK' | 'PREPARE' | 'EXECUTE'
  
  // Operator/Pack Selection
  selectedOperator?: string
  selectedPack?: string
  
  // Capability Resolution
  capabilityResolution?: {
    method: 'native' | 'browser' | 'assisted' | 'delegated' | 'cognitive'
    selectedCapabilities: string[]
    chosenConnector?: string
    fallbackReason?: string
  }
  
  // Execution State
  executionEnabled: boolean
  
  // Performance
  timings: {
    router_ms?: number
    clarifier_ms?: number
    planner_ms?: number
    execution_ms?: number
    total_ms: number
  }
  
  // Model Calls
  modelCalls: Array<{
    stage: string
    model: string
    duration_ms: number
    tokens_in?: number
    tokens_out?: number
  }>
  
  // Cache & Fast Paths
  cacheHits: {
    router?: boolean
    clarifier?: boolean
    planner?: boolean
  }
  fastPaths: {
    skipPlanner?: boolean
    skipVerifier?: boolean
  }
  
  // Outcome
  outcome?: {
    type: 'content' | 'plan' | 'execution_plan' | 'clarification' | 'error'
    contentLength?: number
    planSteps?: number
    executionStarted?: boolean
  }
  
  // Errors
  errors?: string[]
}

const turnTraces: TurnTrace[] = []
const MAX_TURN_TRACES = 1000

/**
 * Create a new turn trace
 */
export function createTurnTrace(
  requestId: string,
  message: string,
  executionEnabled: boolean,
  userId?: string,
  runId?: string
): TurnTrace {
  const trace: TurnTrace = {
    requestId,
    userId,
    timestamp: new Date().toISOString(),
    input: {
      message,
      executionEnabled,
      runId,
    },
    executionEnabled,
    timings: {
      total_ms: 0,
    },
    modelCalls: [],
    cacheHits: {},
    fastPaths: {},
  }
  
  turnTraces.push(trace)
  if (turnTraces.length > MAX_TURN_TRACES) {
    turnTraces.shift()
  }
  
  return trace
}

/**
 * Get turn trace by request ID
 */
export function getTurnTrace(requestId: string): TurnTrace | undefined {
  return turnTraces.find(t => t.requestId === requestId)
}

/**
 * Record router decision
 */
export function recordRouterDecision(
  requestId: string,
  routerOutput: RouterOutput | RouterOutputCanonical
): void {
  const trace = getTurnTrace(requestId)
  if (!trace) return
  
  // Handle both RouterOutput and RouterOutputCanonical types
  const hasActionability = 'actionability' in routerOutput
  const hasRequiresClarification = 'requiresClarification' in routerOutput
  const hasClarificationQuestion = 'clarificationQuestion' in routerOutput
  const hasClarificationOptions = 'clarificationOptions' in routerOutput
  
  trace.routerDecision = {
    mode: routerOutput.mode as 'THINK' | 'PREPARE' | 'EXECUTE',
    domain: routerOutput.domain,
    actionability: hasActionability ? (routerOutput as any).actionability : 'pure_content',
    confidence: {
      mode: typeof routerOutput.confidence === 'object' && 'mode' in routerOutput.confidence
        ? routerOutput.confidence.mode
        : typeof routerOutput.confidence === 'object' && 'score' in routerOutput.confidence
        ? routerOutput.confidence.score
        : 1,
      domain: typeof routerOutput.confidence === 'object' && 'domain' in routerOutput.confidence
        ? routerOutput.confidence.domain
        : typeof routerOutput.confidence === 'object' && 'score' in routerOutput.confidence
        ? routerOutput.confidence.score
        : 1,
      actionability: typeof routerOutput.confidence === 'object' && 'actionability' in routerOutput.confidence
        ? routerOutput.confidence.actionability
        : typeof routerOutput.confidence === 'object' && 'score' in routerOutput.confidence
        ? routerOutput.confidence.score
        : 1,
    },
    requiresClarification: hasRequiresClarification ? (routerOutput as any).requiresClarification : false,
    clarificationQuestion: hasClarificationQuestion ? (routerOutput as any).clarificationQuestion : undefined,
    clarificationOptions: hasClarificationOptions ? (routerOutput as any).clarificationOptions?.map((opt: any) => ({
      label: typeof opt === 'string' ? opt : opt.label || opt.value || '',
      value: typeof opt === 'string' ? opt : opt.value || opt,
    })) : undefined,
  }
  
  trace.intentMode = routerOutput.mode as 'THINK' | 'PREPARE' | 'EXECUTE'
}

/**
 * Record operator/pack selection
 */
export function recordOperatorSelection(
  requestId: string,
  operator?: string,
  pack?: string
): void {
  const trace = getTurnTrace(requestId)
  if (!trace) return
  
  if (operator) trace.selectedOperator = operator
  if (pack) trace.selectedPack = pack
}

/**
 * Record capability resolution
 */
export function recordCapabilityResolution(
  requestId: string,
  resolution: {
    method: 'native' | 'browser' | 'assisted' | 'delegated' | 'cognitive'
    selectedCapabilities: string[]
    chosenConnector?: string
    fallbackReason?: string
  }
): void {
  const trace = getTurnTrace(requestId)
  if (!trace) return
  
  trace.capabilityResolution = resolution
}

/**
 * Record timing
 */
export function recordTurnTiming(
  requestId: string,
  stage: 'router' | 'clarifier' | 'planner' | 'execution',
  durationMs: number
): void {
  const trace = getTurnTrace(requestId)
  if (!trace) return
  
  const timingKey = `${stage}_ms` as keyof typeof trace.timings
  if (timingKey in trace.timings) {
    (trace.timings as any)[timingKey] = durationMs
  }
  
  // Update total
  trace.timings.total_ms = Object.values(trace.timings)
    .filter(v => typeof v === 'number')
    .reduce((sum, v) => sum + (v as number), 0)
}

/**
 * Record model call
 */
export function recordTurnModelCall(
  requestId: string,
  stage: string,
  model: string,
  durationMs: number,
  tokensIn?: number,
  tokensOut?: number
): void {
  const trace = getTurnTrace(requestId)
  if (!trace) return
  
  trace.modelCalls.push({
    stage,
    model,
    duration_ms: durationMs,
    tokens_in: tokensIn,
    tokens_out: tokensOut,
  })
}

/**
 * Record cache hit
 */
export function recordTurnCacheHit(
  requestId: string,
  stage: 'router' | 'clarifier' | 'planner'
): void {
  const trace = getTurnTrace(requestId)
  if (!trace) return
  
  trace.cacheHits[stage] = true
}

/**
 * Record fast path
 */
export function recordTurnFastPath(
  requestId: string,
  fastPath: { skipPlanner?: boolean; skipVerifier?: boolean }
): void {
  const trace = getTurnTrace(requestId)
  if (!trace) return
  
  trace.fastPaths = {
    ...trace.fastPaths,
    ...fastPath,
  }
}

/**
 * Record outcome
 */
export function recordTurnOutcome(
  requestId: string,
  outcome: {
    type: 'content' | 'plan' | 'execution_plan' | 'clarification' | 'error'
    contentLength?: number
    planSteps?: number
    executionStarted?: boolean
  }
): void {
  const trace = getTurnTrace(requestId)
  if (!trace) return
  
  trace.outcome = outcome
}

/**
 * Record error
 */
export function recordTurnError(requestId: string, error: string): void {
  const trace = getTurnTrace(requestId)
  if (!trace) return
  
  if (!trace.errors) trace.errors = []
  trace.errors.push(error)
}

/**
 * Get all turn traces
 */
export function getAllTurnTraces(): TurnTrace[] {
  return turnTraces
}

/**
 * Get last N turn traces
 */
export function getLastTurnTraces(limit: number = 50): TurnTrace[] {
  return turnTraces.slice(-limit)
}

/**
 * Get turn traces by mode
 */
export function getTurnTracesByMode(mode: 'THINK' | 'PREPARE' | 'EXECUTE'): TurnTrace[] {
  return turnTraces.filter(t => t.intentMode === mode)
}

/**
 * Clear turn traces (for testing)
 */
export function clearTurnTraces(): void {
  turnTraces.length = 0
}
