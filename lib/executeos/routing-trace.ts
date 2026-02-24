/**
 * Routing Trace - Dev-Only Instrumentation
 * 
 * Traces message flow to identify routing issues:
 * - user message
 * - router output (mode/domain/actionability/confidence)
 * - selected handler (think responder vs planner vs execute)
 * - pipeline chosen (if any)
 * - capabilities invoked (if any)
 * - whether execution guard allowed/blocked
 */

export interface RoutingTrace {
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
  selectedHandler?: 'think' | 'prepare' | 'execute' | 'unknown'
  pipelineChosen?: string
  capabilitiesInvoked?: string[]
  executionGuardResult?: {
    allowed: boolean
    blocked: boolean
    reason?: string
  }
  planGenerated?: boolean
  stepsExecuted?: number
  errors?: string[]
}

const traces: RoutingTrace[] = []

/**
 * Log routing trace (dev-only)
 */
export function logRoutingTrace(trace: Partial<RoutingTrace> & { requestId: string; userMessage: string }): void {
  if (process.env.LOG_ROUTING_TRACE !== '1') {
    return
  }

  const fullTrace: RoutingTrace = {
    requestId: trace.requestId,
    timestamp: new Date().toISOString(),
    userMessage: trace.userMessage,
    routerOutput: trace.routerOutput,
    selectedHandler: trace.selectedHandler,
    pipelineChosen: trace.pipelineChosen,
    capabilitiesInvoked: trace.capabilitiesInvoked,
    executionGuardResult: trace.executionGuardResult,
    planGenerated: trace.planGenerated,
    stepsExecuted: trace.stepsExecuted,
    errors: trace.errors,
  }

  traces.push(fullTrace)

  // Log to console in dev
  console.log('[ROUTING_TRACE]', JSON.stringify(fullTrace, null, 2))
}

/**
 * Get all traces (for debugging)
 */
export function getTraces(): RoutingTrace[] {
  return traces
}

/**
 * Clear traces
 */
export function clearTraces(): void {
  traces.length = 0
}

/**
 * Get trace by request ID
 */
export function getTrace(requestId: string): RoutingTrace | undefined {
  return traces.find(t => t.requestId === requestId)
}
