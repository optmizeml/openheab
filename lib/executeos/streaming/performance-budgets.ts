/**
 * Streaming Performance Budgets
 * 
 * Ensures streaming meets performance targets:
 * - THINK: 1 model call max unless low confidence
 * - PREPARE: 1 model call max unless plan verification fails
 * - EXECUTE: Parallelize where safe (swarm)
 * 
 * Performance targets:
 * - First visible response < 200ms (status)
 * - First token < 400ms (THINK)
 * - Live step updates < 250ms after event
 */

export interface PerformanceBudget {
  mode: 'THINK' | 'PREPARE' | 'EXECUTE'
  maxModelCalls: number
  firstResponseMs: number
  firstTokenMs: number
  stepUpdateMs: number
  streamingStartMs: number
  totalLatencyMs: number
}

export const PERFORMANCE_BUDGETS: Record<'THINK' | 'PREPARE' | 'EXECUTE', PerformanceBudget> = {
  THINK: {
    mode: 'THINK',
    maxModelCalls: 1,
    firstResponseMs: 200, // Status message
    firstTokenMs: 400, // First content token
    stepUpdateMs: 0, // N/A for THINK
    streamingStartMs: 300, // Start streaming content
    totalLatencyMs: 2000, // Total response time
  },
  PREPARE: {
    mode: 'PREPARE',
    maxModelCalls: 1,
    firstResponseMs: 200, // Status message
    firstTokenMs: 0, // N/A for PREPARE
    stepUpdateMs: 250, // Live step updates
    streamingStartMs: 400, // Start streaming plan
    totalLatencyMs: 3000, // Total plan generation
  },
  EXECUTE: {
    mode: 'EXECUTE',
    maxModelCalls: 2, // Plan + execution (can parallelize)
    firstResponseMs: 200, // Status message
    firstTokenMs: 0, // N/A for EXECUTE
    stepUpdateMs: 250, // Live step updates
    streamingStartMs: 500, // Start streaming plan
    totalLatencyMs: 5000, // Total execution time
  },
}

export interface StreamingMetrics {
  mode: 'THINK' | 'PREPARE' | 'EXECUTE'
  requestId: string
  startTime: number
  firstResponseTime?: number
  firstTokenTime?: number
  streamingStartTime?: number
  modelCalls: number
  stepUpdates: number
  totalLatency?: number
}

/**
 * Track streaming performance
 */
export class StreamingPerformanceTracker {
  private metrics: Map<string, StreamingMetrics> = new Map()

  start(requestId: string, mode: 'THINK' | 'PREPARE' | 'EXECUTE'): void {
    this.metrics.set(requestId, {
      mode,
      requestId,
      startTime: Date.now(),
      modelCalls: 0,
      stepUpdates: 0,
    })
  }

  recordFirstResponse(requestId: string): void {
    const metrics = this.metrics.get(requestId)
    if (metrics && !metrics.firstResponseTime) {
      metrics.firstResponseTime = Date.now() - metrics.startTime
    }
  }

  recordFirstToken(requestId: string): void {
    const metrics = this.metrics.get(requestId)
    if (metrics && !metrics.firstTokenTime) {
      metrics.firstTokenTime = Date.now() - metrics.startTime
    }
  }

  recordStreamingStart(requestId: string): void {
    const metrics = this.metrics.get(requestId)
    if (metrics && !metrics.streamingStartTime) {
      metrics.streamingStartTime = Date.now() - metrics.startTime
    }
  }

  recordModelCall(requestId: string): void {
    const metrics = this.metrics.get(requestId)
    if (metrics) {
      metrics.modelCalls++
    }
  }

  recordStepUpdate(requestId: string): void {
    const metrics = this.metrics.get(requestId)
    if (metrics) {
      metrics.stepUpdates++
    }
  }

  finish(requestId: string): StreamingMetrics | null {
    const metrics = this.metrics.get(requestId)
    if (metrics) {
      metrics.totalLatency = Date.now() - metrics.startTime
      this.metrics.delete(requestId)
      return metrics
    }
    return null
  }

  checkBudget(requestId: string): {
    withinBudget: boolean
    violations: string[]
  } {
    const metrics = this.metrics.get(requestId)
    if (!metrics) {
      return { withinBudget: true, violations: [] }
    }

    const budget = PERFORMANCE_BUDGETS[metrics.mode]
    const violations: string[] = []

    // Check first response time
    if (metrics.firstResponseTime && metrics.firstResponseTime > budget.firstResponseMs) {
      violations.push(`First response ${metrics.firstResponseTime}ms exceeds budget ${budget.firstResponseMs}ms`)
    }

    // Check first token time (THINK only)
    if (metrics.mode === 'THINK' && metrics.firstTokenTime && metrics.firstTokenTime > budget.firstTokenMs) {
      violations.push(`First token ${metrics.firstTokenTime}ms exceeds budget ${budget.firstTokenMs}ms`)
    }

    // Check model calls
    if (metrics.modelCalls > budget.maxModelCalls) {
      violations.push(`Model calls ${metrics.modelCalls} exceeds budget ${budget.maxModelCalls}`)
    }

    // Check streaming start time
    if (metrics.streamingStartTime && metrics.streamingStartTime > budget.streamingStartMs) {
      violations.push(`Streaming start ${metrics.streamingStartTime}ms exceeds budget ${budget.streamingStartMs}ms`)
    }

    // Check total latency
    if (metrics.totalLatency && metrics.totalLatency > budget.totalLatencyMs) {
      violations.push(`Total latency ${metrics.totalLatency}ms exceeds budget ${budget.totalLatencyMs}ms`)
    }

    return {
      withinBudget: violations.length === 0,
      violations,
    }
  }
}

// Global tracker instance
export const streamingTracker = new StreamingPerformanceTracker()
