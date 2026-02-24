/**
 * Performance & Delight Engine
 * 
 * PHASE K — PERFORMANCE & DELIGHT
 * 
 * Hard targets:
 * - THINK first token < 300ms
 * - No unnecessary planner calls
 * - Streaming everywhere possible
 * - Zero blocking spinners
 * 
 * If slow: fall back to THINK immediately with value
 */

import { RouterOutput } from './router'
import type { ExecutionPlanCanonical } from './types/canonical'

export interface PerformanceMetrics {
  requestId: string
  mode: string
  domain: string
  timeToFirstToken?: number // Milliseconds
  totalDuration: number // Milliseconds
  routerDuration: number
  planningDuration?: number
  executionDuration?: number
  streamingEnabled: boolean
  fallbackTriggered: boolean
  fallbackReason?: string
}

export interface PerformanceTarget {
  mode: string
  maxFirstToken: number // Milliseconds
  maxTotalDuration: number // Milliseconds
  streamingRequired: boolean
}

const PERFORMANCE_TARGETS: Record<string, PerformanceTarget> = {
  THINK: {
    mode: 'THINK',
    maxFirstToken: 300, // 300ms target
    maxTotalDuration: 2000, // 2s total
    streamingRequired: true,
  },
  PREPARE: {
    mode: 'PREPARE',
    maxFirstToken: 500, // 500ms target
    maxTotalDuration: 3000, // 3s total
    streamingRequired: false,
  },
  EXECUTE: {
    mode: 'EXECUTE',
    maxFirstToken: 1000, // 1s target (planning takes time)
    maxTotalDuration: 10000, // 10s total
    streamingRequired: false,
  },
}

/**
 * Check if performance target is met
 */
export function checkPerformanceTarget(
  metrics: PerformanceMetrics
): {
  met: boolean
  target?: PerformanceTarget
  violations: string[]
} {
  const target = PERFORMANCE_TARGETS[metrics.mode]
  if (!target) {
    return {
      met: true,
      violations: [],
    }
  }

  const violations: string[] = []

  // Check first token time
  if (metrics.timeToFirstToken !== undefined && metrics.timeToFirstToken > target.maxFirstToken) {
    violations.push(`First token took ${metrics.timeToFirstToken}ms (target: ${target.maxFirstToken}ms)`)
  }

  // Check total duration
  if (metrics.totalDuration > target.maxTotalDuration) {
    violations.push(`Total duration ${metrics.totalDuration}ms (target: ${target.maxTotalDuration}ms)`)
  }

  // Check streaming requirement
  if (target.streamingRequired && !metrics.streamingEnabled) {
    violations.push(`Streaming required but not enabled`)
  }

  return {
    met: violations.length === 0,
    target,
    violations,
  }
}

/**
 * Determine if we should fallback to THINK mode due to slowness
 */
export function shouldFallbackToThink(
  metrics: PerformanceMetrics,
  routerOutput: RouterOutput
): {
  shouldFallback: boolean
  reason?: string
} {
  // If already in THINK mode, no fallback needed
  if (routerOutput.mode === 'THINK') {
    return { shouldFallback: false }
  }

  const target = PERFORMANCE_TARGETS[routerOutput.mode]
  if (!target) {
    return { shouldFallback: false }
  }

  // Check if we're already too slow
  if (metrics.timeToFirstToken !== undefined && metrics.timeToFirstToken > target.maxFirstToken * 2) {
    return {
      shouldFallback: true,
      reason: `First token took ${metrics.timeToFirstToken}ms, falling back to THINK mode for immediate value`,
    }
  }

  // Check if router is taking too long
  if (metrics.routerDuration > 500) {
    return {
      shouldFallback: true,
      reason: `Router took ${metrics.routerDuration}ms, falling back to THINK mode for immediate value`,
    }
  }

  // Check if planning is taking too long (for PREPARE/EXECUTE)
  if (metrics.planningDuration !== undefined && metrics.planningDuration > 2000) {
    return {
      shouldFallback: true,
      reason: `Planning took ${metrics.planningDuration}ms, falling back to THINK mode for immediate value`,
    }
  }

  return { shouldFallback: false }
}

/**
 * Eliminate unnecessary planner calls
 */
export function shouldSkipPlanner(
  routerOutput: RouterOutput,
  previousPlan?: ExecutionPlanCanonical | null
): boolean {
  // Skip planner if:
  // 1. Already in THINK mode (no planning needed)
  if (routerOutput.mode === 'THINK') {
    return true
  }

  // 2. Confidence is very low (should ask for clarification instead)
  // Canonical confidence is an object with score property
  const confidenceScore: number = typeof routerOutput.confidence === 'object' && 'score' in routerOutput.confidence
    ? (routerOutput.confidence as { score: number }).score
    : typeof routerOutput.confidence === 'number'
    ? routerOutput.confidence
    : 0.5
  if (confidenceScore < 0.5) {
    return true
  }

  // 3. Requires clarification (should clarify first)
  if (routerOutput.requiresClarification) {
    return true
  }

  // 4. We have a recent plan that's still valid
  if (previousPlan && isPlanStillValid(previousPlan, routerOutput)) {
    return true
  }

  return false
}

/**
 * Check if a plan is still valid for current router output
 */
function isPlanStillValid(plan: ExecutionPlanCanonical, routerOutput: RouterOutput): boolean {
  // Simple check: canonical plans don't have domain/mode directly
  // Check if plan has steps and is not empty
  if (!plan.steps || plan.steps.length === 0) {
    return false
  }

  // Plan is valid if it has steps (domain/mode matching is handled at router level)
  return true
}

/**
 * Create performance metrics
 */
export function createPerformanceMetrics(
  requestId: string,
  mode: string,
  domain: string
): PerformanceMetrics {
  return {
    requestId,
    mode,
    domain,
    totalDuration: 0,
    routerDuration: 0,
    streamingEnabled: false,
    fallbackTriggered: false,
  }
}

/**
 * Record time to first token
 */
export function recordTimeToFirstToken(
  metrics: PerformanceMetrics,
  timeToFirstToken: number
): void {
  metrics.timeToFirstToken = timeToFirstToken
}

/**
 * Record router duration
 */
export function recordRouterDuration(
  metrics: PerformanceMetrics,
  duration: number
): void {
  metrics.routerDuration = duration
}

/**
 * Record planning duration
 */
export function recordPlanningDuration(
  metrics: PerformanceMetrics,
  duration: number
): void {
  metrics.planningDuration = duration
}

/**
 * Record execution duration
 */
export function recordExecutionDuration(
  metrics: PerformanceMetrics,
  duration: number
): void {
  metrics.executionDuration = duration
}

/**
 * Record total duration
 */
export function recordTotalDuration(
  metrics: PerformanceMetrics,
  duration: number
): void {
  metrics.totalDuration = duration
}

/**
 * Enable streaming
 */
export function enableStreaming(metrics: PerformanceMetrics): void {
  metrics.streamingEnabled = true
}

/**
 * Record fallback
 */
export function recordFallback(
  metrics: PerformanceMetrics,
  reason: string
): void {
  metrics.fallbackTriggered = true
  metrics.fallbackReason = reason
}

/**
 * Get performance summary
 */
export function getPerformanceSummary(metrics: PerformanceMetrics): string {
  const parts: string[] = []

  if (metrics.timeToFirstToken !== undefined) {
    const target = PERFORMANCE_TARGETS[metrics.mode]?.maxFirstToken || 0
    const status = metrics.timeToFirstToken <= target ? '✓' : '⚠'
    parts.push(`${status} First token: ${metrics.timeToFirstToken}ms (target: ${target}ms)`)
  }

  const targetDuration = PERFORMANCE_TARGETS[metrics.mode]?.maxTotalDuration || 0
  const durationStatus = metrics.totalDuration <= targetDuration ? '✓' : '⚠'
  parts.push(`${durationStatus} Total: ${metrics.totalDuration}ms (target: ${targetDuration}ms)`)

  if (metrics.streamingEnabled) {
    parts.push('✓ Streaming enabled')
  } else if (PERFORMANCE_TARGETS[metrics.mode]?.streamingRequired) {
    parts.push('⚠ Streaming required but not enabled')
  }

  if (metrics.fallbackTriggered) {
    parts.push(`⚠ Fallback triggered: ${metrics.fallbackReason}`)
  }

  return parts.join('\n')
}
