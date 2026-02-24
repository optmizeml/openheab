/**
 * EXECUTIONOS SHADOW SDK — Read-Only Safety Mode
 * 
 * package: @executionos/shadow
 * 
 * Provides shadowAssert() function that logs warnings for risky workflows.
 * No writes, read-only safety.
 */

export interface ShadowAssertOptions {
  workflow: string
  riskLevel: 'low' | 'medium' | 'high' | 'critical'
  message: string
  evidence?: string[]
  recommendation?: string
}

export interface ShadowWarning {
  timestamp: string
  workflow: string
  riskLevel: ShadowAssertOptions['riskLevel']
  message: string
  evidence: string[]
  recommendation?: string
}

class ShadowLogger {
  private warnings: ShadowWarning[] = []

  log(warning: ShadowWarning): void {
    this.warnings.push(warning)

    // Log to console with appropriate level
    const emoji = this.getEmojiForRiskLevel(warning.riskLevel)
    const color = this.getColorForRiskLevel(warning.riskLevel)

    console.warn(
      `${emoji} [Shadow] ${warning.workflow}: ${warning.message}`
    )

    if (warning.evidence.length > 0) {
      console.warn(`   Evidence:`, warning.evidence)
    }

    if (warning.recommendation) {
      console.warn(`   Recommendation: ${warning.recommendation}`)
    }
  }

  getWarnings(): ShadowWarning[] {
    return [...this.warnings]
  }

  clear(): void {
    this.warnings = []
  }

  getSummary(): {
    total: number
    byRiskLevel: Record<string, number>
  } {
    const summary = {
      total: this.warnings.length,
      byRiskLevel: {
        low: 0,
        medium: 0,
        high: 0,
        critical: 0,
      },
    }

    for (const warning of this.warnings) {
      summary.byRiskLevel[warning.riskLevel]++
    }

    return summary
  }

  private getEmojiForRiskLevel(riskLevel: ShadowAssertOptions['riskLevel']): string {
    switch (riskLevel) {
      case 'low':
        return '🔵'
      case 'medium':
        return '🟡'
      case 'high':
        return '🟠'
      case 'critical':
        return '🔴'
    }
  }

  private getColorForRiskLevel(riskLevel: ShadowAssertOptions['riskLevel']): string {
    switch (riskLevel) {
      case 'low':
        return '\x1b[34m' // Blue
      case 'medium':
        return '\x1b[33m' // Yellow
      case 'high':
        return '\x1b[35m' // Magenta
      case 'critical':
        return '\x1b[31m' // Red
    }
  }
}

const logger = new ShadowLogger()

/**
 * Shadow Assert — Logs warnings for risky workflows.
 * 
 * Read-only safety: No writes, no execution, only observation.
 * 
 * @example
 * ```typescript
 * shadowAssert({
 *   workflow: 'invoice_payment',
 *   riskLevel: 'high',
 *   message: 'Duplicate state transition detected',
 *   evidence: ['State changed from pending to paid twice'],
 *   recommendation: 'Use ExecutionOS to prevent duplicate transitions'
 * })
 * ```
 */
export function shadowAssert(options: ShadowAssertOptions): void {
  const warning: ShadowWarning = {
    timestamp: new Date().toISOString(),
    workflow: options.workflow,
    riskLevel: options.riskLevel,
    message: options.message,
    evidence: options.evidence || [],
    recommendation: options.recommendation,
  }

  logger.log(warning)
}

/**
 * Get all shadow warnings.
 */
export function getShadowWarnings(): ShadowWarning[] {
  return logger.getWarnings()
}

/**
 * Get shadow warnings summary.
 */
export function getShadowSummary(): {
  total: number
  byRiskLevel: Record<string, number>
} {
  return logger.getSummary()
}

/**
 * Clear all shadow warnings.
 */
export function clearShadowWarnings(): void {
  logger.clear()
}

/**
 * Helper: Detect retry pattern
 */
export function detectRetryPattern(
  workflow: string,
  retryCount: number,
  maxRetries: number
): void {
  if (retryCount > maxRetries * 0.8) {
    shadowAssert({
      workflow,
      riskLevel: 'high',
      message: `High retry rate detected: ${retryCount}/${maxRetries}`,
      evidence: [`Retry count: ${retryCount}`, `Max retries: ${maxRetries}`],
      recommendation: 'Use ExecutionOS to eliminate retries with guaranteed delivery',
    })
  }
}

/**
 * Helper: Detect duplicate state transition
 */
export function detectDuplicateTransition(
  workflow: string,
  subject: string,
  fromState: string,
  toState: string,
  count: number
): void {
  if (count > 1) {
    shadowAssert({
      workflow,
      riskLevel: 'critical',
      message: `Duplicate state transition detected: ${fromState} → ${toState} (${count} times)`,
      evidence: [
        `Subject: ${subject}`,
        `Transition: ${fromState} → ${toState}`,
        `Count: ${count}`,
      ],
      recommendation: 'Use ExecutionOS to prevent duplicate transitions with idempotency',
    })
  }
}

/**
 * Helper: Detect reconciliation loop
 */
export function detectReconciliationLoop(
  workflow: string,
  frequency: string,
  inconsistencyCount: number
): void {
  shadowAssert({
    workflow,
    riskLevel: 'high',
    message: `Reconciliation loop detected: ${frequency}`,
    evidence: [
      `Frequency: ${frequency}`,
      `Inconsistencies found: ${inconsistencyCount}`,
    ],
    recommendation: 'Use ExecutionOS to eliminate reconciliation with canonical state',
  })
}

/**
 * Helper: Detect webhook repair
 */
export function detectWebhookRepair(
  workflow: string,
  repairCount: number,
  failureReason?: string
): void {
  shadowAssert({
    workflow,
    riskLevel: 'medium',
    message: `Webhook repair detected: ${repairCount} repairs`,
    evidence: [
      `Repair count: ${repairCount}`,
      ...(failureReason ? [`Failure reason: ${failureReason}`] : []),
    ],
    recommendation: 'Use ExecutionOS to eliminate webhook repairs with reliable state stream',
  })
}

/**
 * Helper: Detect eventual consistency issue
 */
export function detectEventualConsistency(
  workflow: string,
  inconsistencyCount: number,
  subjects: string[]
): void {
  shadowAssert({
    workflow,
    riskLevel: 'high',
    message: `Eventual consistency issue detected: ${inconsistencyCount} inconsistencies`,
    evidence: [
      `Inconsistency count: ${inconsistencyCount}`,
      `Affected subjects: ${subjects.length}`,
    ],
    recommendation: 'Use ExecutionOS to eliminate eventual consistency with canonical state',
  })
}

// Export default
export default {
  shadowAssert,
  getShadowWarnings,
  getShadowSummary,
  clearShadowWarnings,
  detectRetryPattern,
  detectDuplicateTransition,
  detectReconciliationLoop,
  detectWebhookRepair,
  detectEventualConsistency,
}
