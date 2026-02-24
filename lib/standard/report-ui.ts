/**
 * REPORT UI JSON FORMAT — Machine + Human Readable Reports
 * 
 * Provides standardized format for Instant Payoff Mode reports.
 */

export interface ReportUI {
  version: string
  generated_at: string
  report_type: 'simulation' | 'shadow' | 'drift' | 'combined'
  title: string
  summary: {
    human_readable: string
    machine_readable: {
      cost_savings_per_month: number
      engineer_hours_saved_per_month: number
      disputes_prevented_per_month: number
      manual_reviews_prevented_per_month: number
      polling_patterns_eliminated: number
      files_to_remove: number
      integration_time_minutes: number
      roi_days: number
    }
  }
  sections: Array<{
    id: string
    title: string
    human_readable: string
    machine_readable: Record<string, unknown>
    severity: 'info' | 'warning' | 'error' | 'critical'
    actionable: boolean
    action?: {
      type: 'delete_file' | 'refactor_code' | 'integrate_executionos' | 'review_manually'
      description: string
      files?: string[]
      code_snippets?: Array<{ file: string; line: number; code: string }>
    }
  }>
  visualizations?: Array<{
    type: 'chart' | 'table' | 'timeline' | 'heatmap'
    title: string
    data: unknown
  }>
  next_steps: Array<{
    step: number
    title: string
    description: string
    estimated_time_minutes: number
    command?: string
  }>
}

/**
 * Generate Report UI JSON from simulation result.
 */
export function generateSimulationReportUI(
  simulationResult: {
    prevented_manual_reviews: number
    disputes_prevented: number
    polling_eliminated: number
    engineer_hours_saved: number
    cost_estimate_usd: number
    removable_files: string[]
    detected_patterns: Record<string, unknown[]>
    summary: {
      total_patterns_detected: number
      total_cost_per_month: number
      integration_time_minutes: number
      roi_days: number
    }
  }
): ReportUI {
  const sections: ReportUI['sections'] = []

  // Section: Retries
  if (simulationResult.detected_patterns.retries?.length > 0) {
    sections.push({
      id: 'retries',
      title: 'Retry Patterns Detected',
      human_readable: `Found ${simulationResult.detected_patterns.retries.length} retry patterns. These indicate unreliable operations that require multiple attempts. ExecutionOS eliminates retries with guaranteed delivery.`,
      machine_readable: {
        count: simulationResult.detected_patterns.retries.length,
        patterns: simulationResult.detected_patterns.retries,
      },
      severity: 'warning',
      actionable: true,
      action: {
        type: 'integrate_executionos',
        description: 'Replace retry logic with ExecutionOS state stream',
        files: simulationResult.detected_patterns.retries.map((r: any) => r.file),
      },
    })
  }

  // Section: Reconciliation Loops
  if (simulationResult.detected_patterns.reconciliation_loops?.length > 0) {
    sections.push({
      id: 'reconciliation',
      title: 'Reconciliation Loops Detected',
      human_readable: `Found ${simulationResult.detected_patterns.reconciliation_loops.length} reconciliation loops. These run periodically to fix inconsistencies. ExecutionOS eliminates reconciliation with canonical state.`,
      machine_readable: {
        count: simulationResult.detected_patterns.reconciliation_loops.length,
        patterns: simulationResult.detected_patterns.reconciliation_loops,
      },
      severity: 'error',
      actionable: true,
      action: {
        type: 'delete_file',
        description: 'Delete reconciliation code - ExecutionOS handles consistency',
        files: simulationResult.detected_patterns.reconciliation_loops.map((r: any) => r.file),
      },
    })
  }

  // Section: Webhook Repairs
  if (simulationResult.detected_patterns.webhook_repairs?.length > 0) {
    sections.push({
      id: 'webhook_repairs',
      title: 'Webhook Repair Patterns Detected',
      human_readable: `Found ${simulationResult.detected_patterns.webhook_repairs.length} webhook repair patterns. These indicate unreliable webhook delivery. ExecutionOS provides reliable state stream.`,
      machine_readable: {
        count: simulationResult.detected_patterns.webhook_repairs.length,
        patterns: simulationResult.detected_patterns.webhook_repairs,
      },
      severity: 'warning',
      actionable: true,
      action: {
        type: 'refactor_code',
        description: 'Replace webhook handlers with ExecutionOS state subscription',
        files: simulationResult.detected_patterns.webhook_repairs.map((w: any) => w.file),
      },
    })
  }

  // Section: Duplicate Transitions
  if (simulationResult.detected_patterns.duplicate_transitions?.length > 0) {
    sections.push({
      id: 'duplicates',
      title: 'Duplicate State Transitions Detected',
      human_readable: `Found ${simulationResult.detected_patterns.duplicate_transitions.length} duplicate transition patterns. These can cause disputes and inconsistencies. ExecutionOS prevents duplicates with idempotency.`,
      machine_readable: {
        count: simulationResult.detected_patterns.duplicate_transitions.length,
        patterns: simulationResult.detected_patterns.duplicate_transitions,
      },
      severity: 'critical',
      actionable: true,
      action: {
        type: 'integrate_executionos',
        description: 'Use ExecutionOS to prevent duplicate transitions',
        files: simulationResult.detected_patterns.duplicate_transitions.map((d: any) => d.file),
      },
    })
  }

  // Section: Eventual Consistency
  if (simulationResult.detected_patterns.eventual_consistency?.length > 0) {
    sections.push({
      id: 'consistency',
      title: 'Eventual Consistency Issues Detected',
      human_readable: `Found ${simulationResult.detected_patterns.eventual_consistency.length} eventual consistency patterns. These indicate state drift between systems. ExecutionOS provides canonical state.`,
      machine_readable: {
        count: simulationResult.detected_patterns.eventual_consistency.length,
        patterns: simulationResult.detected_patterns.eventual_consistency,
      },
      severity: 'error',
      actionable: true,
      action: {
        type: 'integrate_executionos',
        description: 'Use ExecutionOS canonical state to eliminate drift',
        files: simulationResult.detected_patterns.eventual_consistency.map((e: any) => e.file),
      },
    })
  }

  return {
    version: '1.0.0',
    generated_at: new Date().toISOString(),
    report_type: 'simulation',
    title: 'Instant Payoff Mode - Value Before Integration',
    summary: {
      human_readable: `Analysis detected ${simulationResult.summary.total_patterns_detected} patterns that cost $${simulationResult.cost_estimate_usd.toFixed(2)}/month. Integration takes ${simulationResult.summary.integration_time_minutes} minutes with ROI in ${simulationResult.summary.roi_days} days.`,
      machine_readable: {
        cost_savings_per_month: simulationResult.cost_estimate_usd,
        engineer_hours_saved_per_month: simulationResult.engineer_hours_saved,
        disputes_prevented_per_month: simulationResult.disputes_prevented,
        manual_reviews_prevented_per_month: simulationResult.prevented_manual_reviews,
        polling_patterns_eliminated: simulationResult.polling_eliminated,
        files_to_remove: simulationResult.removable_files.length,
        integration_time_minutes: simulationResult.summary.integration_time_minutes,
        roi_days: simulationResult.summary.roi_days,
      },
    },
    sections,
    visualizations: [
      {
        type: 'chart',
        title: 'Cost Breakdown by Pattern Type',
        data: {
          retries: simulationResult.detected_patterns.retries?.reduce((sum: number, r: any) => sum + r.estimated_cost_per_month, 0) || 0,
          reconciliation: simulationResult.detected_patterns.reconciliation_loops?.reduce((sum: number, r: any) => sum + r.estimated_cost_per_month, 0) || 0,
          webhook_repairs: simulationResult.detected_patterns.webhook_repairs?.reduce((sum: number, w: any) => sum + w.estimated_cost_per_month, 0) || 0,
          duplicates: simulationResult.detected_patterns.duplicate_transitions?.reduce((sum: number, d: any) => sum + d.estimated_cost_per_month, 0) || 0,
          consistency: simulationResult.detected_patterns.eventual_consistency?.reduce((sum: number, e: any) => sum + e.estimated_cost_per_month, 0) || 0,
        },
      },
    ],
    next_steps: [
      {
        step: 1,
        title: 'Review Detected Patterns',
        description: 'Review the detected patterns and their estimated costs',
        estimated_time_minutes: 5,
      },
      {
        step: 2,
        title: 'Generate Adapter',
        description: 'Generate ExecutionOS adapter for your system',
        estimated_time_minutes: 5,
        command: 'collapse-cli generate-adapter --system your-system',
      },
      {
        step: 3,
        title: 'Deploy Mirror Worker',
        description: 'Deploy ExecutionOS Mirror Worker',
        estimated_time_minutes: 10,
        command: 'cd packages/mirror-worker && docker build -t mirror-worker .',
      },
      {
        step: 4,
        title: 'Delete Workflow Code',
        description: 'Delete the detected workflow code',
        estimated_time_minutes: 10,
        command: 'collapse-cli create-patch --repo .',
      },
    ],
  }
}

/**
 * Generate Report UI JSON from drift report.
 */
export function generateDriftReportUI(
  driftReport: {
    target: string
    observed_at: string
    divergences: Array<{
      subject_type: string
      subject_fingerprint: string
      local_state: string
      public_signal: string
      divergence_type: string
      confidence: number
      evidence: string[]
    }>
    summary: {
      total_divergences: number
      high_confidence_divergences: number
      estimated_disputes_prevented: number
      estimated_reconciliation_savings_hours: number
    }
  }
): ReportUI {
  const sections: ReportUI['sections'] = []

  // Group divergences by type
  const byType = new Map<string, typeof driftReport.divergences>()
  for (const divergence of driftReport.divergences) {
    const existing = byType.get(divergence.divergence_type) || []
    existing.push(divergence)
    byType.set(divergence.divergence_type, existing)
  }

  for (const [type, divergences] of byType.entries()) {
    sections.push({
      id: `divergence_${type}`,
      title: `${type.replace('_', ' ').toUpperCase()} Divergences`,
      human_readable: `Found ${divergences.length} ${type} divergences between local state and public signals. These indicate state drift that can cause disputes and require reconciliation.`,
      machine_readable: {
        type,
        count: divergences.length,
        divergences,
      },
      severity: divergences.length > 5 ? 'error' : 'warning',
      actionable: true,
      action: {
        type: 'integrate_executionos',
        description: 'Use ExecutionOS canonical state to eliminate drift',
      },
    })
  }

  return {
    version: '1.0.0',
    generated_at: new Date().toISOString(),
    report_type: 'drift',
    title: `Truth Shadow - Drift Report for ${driftReport.target}`,
    summary: {
      human_readable: `Observed ${driftReport.summary.total_divergences} divergences (${driftReport.summary.high_confidence_divergences} high confidence). Estimated ${driftReport.summary.estimated_disputes_prevented} disputes prevented and ${driftReport.summary.estimated_reconciliation_savings_hours} hours saved per month.`,
      machine_readable: {
        cost_savings_per_month: driftReport.summary.estimated_reconciliation_savings_hours * 150, // $150/hour
        engineer_hours_saved_per_month: driftReport.summary.estimated_reconciliation_savings_hours,
        disputes_prevented_per_month: driftReport.summary.estimated_disputes_prevented,
        manual_reviews_prevented_per_month: 0,
        polling_patterns_eliminated: 0,
        files_to_remove: 0,
        integration_time_minutes: 30,
        roi_days: 0,
      },
    },
    sections,
    next_steps: [
      {
        step: 1,
        title: 'Review Divergences',
        description: 'Review detected divergences and their evidence',
        estimated_time_minutes: 10,
      },
      {
        step: 2,
        title: 'Integrate ExecutionOS',
        description: 'Integrate ExecutionOS to eliminate drift',
        estimated_time_minutes: 30,
        command: 'collapse-cli generate-adapter --system your-system',
      },
    ],
  }
}
