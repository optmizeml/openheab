/**
 * Performance Instrumentation
 * 
 * PHASE 1: Measure (No Guessing)
 * 
 * Tracks end-to-end latency for each conversation turn:
 * - t_router_ms
 * - t_clarifier_ms
 * - t_memory_ms
 * - t_planner_ms
 * - t_verifier_ms
 * - t_response_ms
 * - total_ms
 * - model_name per call
 * - cache_hit flags
 */

export interface PerformanceTrace {
  requestId: string
  userId?: string
  message: string
  timings: {
    t_router_ms?: number
    t_clarifier_ms?: number
    t_memory_ms?: number
    t_planner_ms?: number
    t_verifier_ms?: number
    t_response_ms?: number
    total_ms: number
  }
  modelCalls: Array<{
    stage: string
    model_name: string
    duration_ms: number
    tokens_in?: number
    tokens_out?: number
  }>
  cacheHits: {
    router?: boolean
    clarifier?: boolean
    memory?: boolean
    planner?: boolean
  }
  fastPathUsed?: {
    router?: boolean
    skipPlanner?: boolean
    skipVerifier?: boolean
  }
  mode?: 'THINK' | 'PREPARE' | 'EXECUTE'
  domain?: string
  timestamp: string
}

const traces: PerformanceTrace[] = []
const MAX_TRACES = 1000 // Keep last 1000 traces

/**
 * Create a new performance trace
 */
export function createTrace(requestId: string, message: string, userId?: string): PerformanceTrace {
  const trace: PerformanceTrace = {
    requestId,
    userId,
    message,
    timings: {
      total_ms: 0,
    },
    modelCalls: [],
    cacheHits: {},
    timestamp: new Date().toISOString(),
  }
  
  traces.push(trace)
  if (traces.length > MAX_TRACES) {
    traces.shift() // Remove oldest
  }
  
  return trace
}

/**
 * Get trace by request ID
 */
export function getTrace(requestId: string): PerformanceTrace | undefined {
  return traces.find(t => t.requestId === requestId)
}

/**
 * Record timing for a stage
 */
export function recordTiming(requestId: string, stage: 'router' | 'clarifier' | 'memory' | 'planner' | 'verifier' | 'response', durationMs: number): void {
  const trace = getTrace(requestId)
  if (!trace) return
  
  const timingKey = `t_${stage}_ms` as keyof typeof trace.timings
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
export function recordModelCall(
  requestId: string,
  stage: string,
  modelName: string,
  durationMs: number,
  tokensIn?: number,
  tokensOut?: number
): void {
  const trace = getTrace(requestId)
  if (!trace) return
  
  trace.modelCalls.push({
    stage,
    model_name: modelName,
    duration_ms: durationMs,
    tokens_in: tokensIn,
    tokens_out: tokensOut,
  })
}

/**
 * Record cache hit
 */
export function recordCacheHit(requestId: string, stage: 'router' | 'clarifier' | 'memory' | 'planner'): void {
  const trace = getTrace(requestId)
  if (!trace) return
  
  trace.cacheHits[stage] = true
}

/**
 * Record fast path usage
 */
export function recordFastPath(requestId: string, fastPath: { router?: boolean; skipPlanner?: boolean; skipVerifier?: boolean }): void {
  const trace = getTrace(requestId)
  if (!trace) return
  
  trace.fastPathUsed = {
    ...trace.fastPathUsed,
    ...fastPath,
  }
}

/**
 * Record mode and domain
 */
export function recordMode(requestId: string, mode: 'THINK' | 'PREPARE' | 'EXECUTE', domain?: string): void {
  const trace = getTrace(requestId)
  if (!trace) return
  
  trace.mode = mode
  trace.domain = domain
}

/**
 * Get all traces
 */
export function getAllTraces(): PerformanceTrace[] {
  return traces
}

/**
 * Get traces by mode
 */
export function getTracesByMode(mode: 'THINK' | 'PREPARE' | 'EXECUTE'): PerformanceTrace[] {
  return traces.filter(t => t.mode === mode)
}

/**
 * Calculate percentiles
 */
export function calculatePercentiles(traces: PerformanceTrace[], field: keyof PerformanceTrace['timings']): { p50: number; p95: number; p99: number } {
  const values = traces
    .map(t => t.timings[field])
    .filter((v): v is number => typeof v === 'number')
    .sort((a, b) => a - b)
  
  if (values.length === 0) {
    return { p50: 0, p95: 0, p99: 0 }
  }
  
  const p50 = values[Math.floor(values.length * 0.5)]
  const p95 = values[Math.floor(values.length * 0.95)]
  const p99 = values[Math.floor(values.length * 0.99)]
  
  return { p50, p95, p99 }
}

/**
 * Get slowest traces
 */
export function getSlowestTraces(limit: number = 10): PerformanceTrace[] {
  return [...traces]
    .sort((a, b) => b.timings.total_ms - a.timings.total_ms)
    .slice(0, limit)
}

/**
 * Get performance summary
 */
export function getPerformanceSummary(): {
  totalTraces: number
  byMode: Record<string, { count: number; p50: number; p95: number }>
  slowest: PerformanceTrace[]
  cacheHitRates: Record<string, number>
  fastPathUsage: { skipPlanner: number; skipVerifier: number }
} {
  const byMode: Record<string, { count: number; p50: number; p95: number }> = {}
  
  for (const mode of ['THINK', 'PREPARE', 'EXECUTE'] as const) {
    const modeTraces = getTracesByMode(mode)
    if (modeTraces.length > 0) {
      const percentiles = calculatePercentiles(modeTraces, 'total_ms')
      byMode[mode] = {
        count: modeTraces.length,
        p50: percentiles.p50,
        p95: percentiles.p95,
      }
    }
  }
  
  // Calculate cache hit rates
  const cacheHitRates: Record<string, number> = {}
  for (const stage of ['router', 'clarifier', 'memory', 'planner'] as const) {
    const hits = traces.filter(t => t.cacheHits[stage]).length
    cacheHitRates[stage] = traces.length > 0 ? hits / traces.length : 0
  }
  
  // Fast path usage
  const skipPlanner = traces.filter(t => t.fastPathUsed?.skipPlanner).length
  const skipVerifier = traces.filter(t => t.fastPathUsed?.skipVerifier).length
  
  return {
    totalTraces: traces.length,
    byMode,
    slowest: getSlowestTraces(5),
    cacheHitRates,
    fastPathUsage: {
      skipPlanner,
      skipVerifier,
    },
  }
}

/**
 * Clear traces (for testing)
 */
export function clearTraces(): void {
  traces.length = 0
}
